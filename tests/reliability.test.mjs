import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, existsSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseSenateRoster, parseHouseRoster, normalizePressArticle} from '../lib/sync.ts';
import {officialUrl} from '../lib/official-fetch.ts';
const root=fileURLToPath(new URL('../', import.meta.url));
const moduleUrl=new URL('../lib/db.ts',import.meta.url).href;
function child(code,path) {return new Promise((resolve,reject)=>{const proc=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',code],{cwd:root,env:{...process.env,DATABASE_PATH:path}});let err='';proc.stderr.on('data',b=>err+=b);proc.on('error',reject);proc.on('exit',exit=>exit===0?resolve():reject(Error(err)));});}
test('importing a database module never creates a database during build collection',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'capitol-lazy-'));const path=join(dir,'not-created.sqlite');
 try{await child(`await import(${JSON.stringify(moduleUrl)})`,path);assert.equal(existsSync(path),false);}finally{rmSync(dir,{recursive:true,force:true});}
});
test('parallel workers initialize one database without locking errors or preselected records',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'capitol-lock-'));const path=join(dir,'concurrent.sqlite');
 try{await Promise.all(Array.from({length:8},()=>child(`const db=await import(${JSON.stringify(moduleUrl)}); if(db.members().length!==0||db.statements().length!==0)throw Error('Unexpected default data');`,path)));
 await child(`const db=await import(${JSON.stringify(moduleUrl)});if(db.members().length!==0||db.statements().length!==0)throw Error('Unexpected default data');`,path);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('original data route and primary records route are present and not ignored by Git',()=>{
 for(const route of ['app/api/data/route.ts','app/api/records/route.ts']){assert.ok(existsSync(join(root,route)));assert.equal(spawnSync('git',['check-ignore',route],{cwd:root}).status,1);}
});
test('official Senate and House fixtures retain source identities, party and district',()=>{
 const senate=parseSenateRoster(readFileSync(new URL('./fixtures/senate.xml',import.meta.url),'utf8'));
 const house=parseHouseRoster(readFileSync(new URL('./fixtures/house.xml',import.meta.url),'utf8'));
 assert.ok(senate.some(m=>m.id==='A000382'&&m.party==='Democratic'&&m.chamber==='Senate'));
 assert.ok(house[0].id==='B001323'&&house[0].party==='Republican'&&house[0].district==='At Large');
 assert.throws(()=>parseHouseRoster('<html>Source unavailable</html>'));
});
test('official press API retains UTC publication time, URL and excerpt attribution',()=>{
 const article=JSON.parse(readFileSync(new URL('./fixtures/press.json',import.meta.url),'utf8'));
 const row=normalizePressArticle(article,'TEST_ONLY','https://www.senate.gov/test-adapter-only');
 assert.equal(row.url,article.link);assert.equal(row.publishedAt,article.date_gmt+'.000Z');assert.equal(row.verification,'Official API');assert.ok(row.body.startsWith('Official publication excerpt:'));assert.ok(!row.body.includes('<p>'));
 assert.throws(()=>normalizePressArticle({...article,date_gmt:null},'TEST_ONLY','https://www.senate.gov/test-adapter-only'));
 assert.throws(()=>normalizePressArticle({...article,link:'https://www.house.gov/'},'TEST_ONLY','https://www.senate.gov/test-adapter-only'));
});
test('official fetch rejects private, spoofed, credential-bearing and nonstandard-port URLs',()=>{
 for(const url of ['http://www.senate.gov/','https://localhost/','https://senate.gov.attacker.com/','https://user:secret@www.senate.gov/','https://www.senate.gov:8443/'])assert.throws(()=>officialUrl(url));
 assert.equal(officialUrl('https://clerk.house.gov/xml/lists/MemberData.xml').hostname,'clerk.house.gov');
});
test('invalid integration configuration does not hide healthy stored records',async()=>{
 const {sourceConfiguration}=await import('../lib/source-config.ts');const old=process.env.OFFICIAL_PRESS_APIS_JSON;
 try{process.env.OFFICIAL_PRESS_APIS_JSON='broken-json';const info=sourceConfiguration();assert.equal(info.pressApiCount,0);assert.ok(info.configurationWarning.includes('invalid'));}
 finally{if(old===undefined)delete process.env.OFFICIAL_PRESS_APIS_JSON;else process.env.OFFICIAL_PRESS_APIS_JSON=old;}
});

test('new installs do not select an office or default communications source',async()=>{
 const {DEFAULT_PRESS_APIS,sourceConfiguration}=await import('../lib/source-config.ts');const old=process.env.OFFICIAL_PRESS_APIS_JSON;
 try{delete process.env.OFFICIAL_PRESS_APIS_JSON;assert.deepEqual(DEFAULT_PRESS_APIS,[]);assert.equal(sourceConfiguration().pressApiCount,0);}
 finally{if(old===undefined)delete process.env.OFFICIAL_PRESS_APIS_JSON;else process.env.OFFICIAL_PRESS_APIS_JSON=old;}
});

test('empty RSS mapping is shown as not configured',async()=>{
 const {sourceConfiguration}=await import('../lib/source-config.ts');const old=process.env.OFFICIAL_FEEDS_JSON;
 try{process.env.OFFICIAL_FEEDS_JSON='[]';assert.equal(sourceConfiguration().rssConfigured,false);}
 finally{if(old===undefined)delete process.env.OFFICIAL_FEEDS_JSON;else process.env.OFFICIAL_FEEDS_JSON=old;}
});
