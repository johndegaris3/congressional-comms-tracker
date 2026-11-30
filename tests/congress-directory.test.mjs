import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {congressMember,retrieveCongressMembers} from '../lib/congress-directory.ts';
const directory=mkdtempSync(join(tmpdir(),'tracker-congress-test-'));
process.env.DATABASE_PATH=join(directory,'fixture.sqlite');
// Synthetic identities stay in this isolated test database.
const row=(i)=>({bioguideId:`Z${String(i).padStart(6,'0')}`,name:`Fixture${i}, Example`,partyName:'Democratic',state:'California',district:i===0?undefined:1,terms:{item:[{chamber:i===0?'Senate':'House of Representatives',startYear:2025}]},updateDate:'synthetic-v1',depiction:{imageUrl:'https://www.congress.gov/img/member/test_200.jpg'}});
test('Congress.gov fields preserve Bioguide identity, normalized filters, official photo and current-only leadership',()=>{
 const m=congressMember(row(1),{bioguideId:'Z000001',directOrderName:'Example Fixture',officialWebsiteUrl:'https://fixture.house.gov',terms:[{chamber:'House of Representatives',stateCode:'CA',memberType:'Representative'}],leadership:[{type:'Old role',current:false},{type:'Current role',current:true}]});
 assert.equal(m.id,'Z000001');assert.equal(m.chamber,'House');assert.equal(m.state,'CA');assert.equal(m.district,'1');assert.equal(m.url,'https://fixture.house.gov');assert.equal(m.image,row(1).depiction.imageUrl);assert.deepEqual(m.leadership,['Current role']);
 assert.equal(congressMember({...row(1),district:0}).district,'At Large');
 assert.equal(congressMember({...row(1),district:undefined},{terms:[{chamber:'House of Representatives',stateCode:'VI',memberType:'Delegate'}]}).district,'Delegate');
 assert.throws(()=>congressMember(row(1),{bioguideId:'Z999999'}),/identity/);
});
test('complete pagination, bounded detail requests and cached details',async()=>{
 const rows=Array.from({length:251},(_,i)=>row(i));let detailCalls=0;let active=0;let maxActive=0;
 const request=async value=>{const u=new URL(value);const id=u.pathname.split('/').at(-1);if(id==='member'){const offset=Number(u.searchParams.get('offset'));return JSON.stringify({members:rows.slice(offset,offset+250),pagination:{count:251}});}detailCalls++;active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setImmediate(r));active--;return JSON.stringify({member:{bioguideId:id,currentMember:true}});};
 const first=await retrieveCongressMembers(request);assert.equal(first.rows.length,251);assert.equal(first.failedDetails,0);assert.equal(detailCalls,251);assert.ok(maxActive<=8);
 await retrieveCongressMembers(request);assert.equal(detailCalls,251);
 await assert.rejects(retrieveCongressMembers(async()=>JSON.stringify({members:[row(0),row(0)],pagination:{count:2}})),/incomplete or duplicated/);
 await assert.rejects(retrieveCongressMembers(async()=>{throw Error('Synthetic outage');}),/Synthetic outage/);
 rmSync(directory,{recursive:true,force:true});
});
