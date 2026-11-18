import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {filterStatements} from '../lib/filter.ts';import {csvCell} from '../lib/csv.ts';
const rows=[{memberId:'A',source:'Speech',subject:'Energy',publishedAt:'2026-11-17',title:'Grid reform',body:'Power transmission'},{memberId:'B',source:'Interview',subject:'Health',publishedAt:'2026-11-16',title:'Care access',body:'Hospitals'}];
test('filters combine member, date, source, subject and keyword',()=>{assert.equal(filterStatements(rows,new URLSearchParams({member:'A',from:'2026-11-17',to:'2026-11-17',q:'GRID',subject:'Energy',source:'Speech'})).length,1);assert.equal(filterStatements(rows,new URLSearchParams({member:'B',subject:'Energy'})).length,0);});
test('date range includes entire publication day',()=>assert.equal(filterStatements(rows,new URLSearchParams({to:'2026-11-16'})).length,1));
test('CSV escapes quotes, newlines and formula injection',()=>{assert.equal(csvCell('a"b'),'"a""b"');assert.equal(csvCell('=SUM(A1)'),'"\'=SUM(A1)"');assert.equal(csvCell('a\nb'),'"a\nb"');});
test('SQLite starts empty, persists explicit records, deduplicates URLs, and enforces references',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'capitol-test-'));process.env.DATABASE_PATH=join(dir,'test.sqlite');
 try{const db=await import('../lib/db.ts');assert.equal(db.members().length,0);assert.equal(db.statements().length,0);
 // Test-only storage contracts; not congressional information.
 const member={id:'TEST_ONLY',name:'Storage contract fixture',party:'Test',state:'Test',district:'Test',chamber:'Test',bio:'Test fixture only',image:'',url:'https://www.senate.gov/',updatedAt:'2020-01-01'};
 db.saveMember(member);
 const record={id:'test-record',memberId:member.id,title:'Storage test only',body:'Not a congressional statement.',publishedAt:'2020-01-01',precision:'date',source:'Press release',url:'https://www.senate.gov/storage-test-only',subject:'Test',verification:'Unverified',provenance:'Synthetic unit-test fixture; never imported by the application.',retrievedAt:'2020-01-01T00:00:00Z'};
 assert.equal(Number(db.saveStatement(record)),1);assert.equal(Number(db.saveStatement({...record,id:'duplicate'})),0);
 assert.throws(()=>db.saveStatement({...record,id:'bad',memberId:'unknown',url:'https://www.senate.gov/invalid-test-only'}));assert.equal(db.statements().length,1);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
