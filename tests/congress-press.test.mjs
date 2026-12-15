// Synthetic fixtures only: no real congressional records are created by these tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Congress Press archive: month downloaded once, split per member, official sites only', async () => {
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'congress-press-')),'fixture.sqlite');
 const {archiveCandidates,monthsFor}=await import('../lib/congress-press.ts');
 const member={id:'Z000001',name:'Example Fixture',url:'https://fixture.senate.gov/'};
 const lines=[
  {url:'http://fixture.senate.gov/news/a',title:'Fixture Statement on Synthetic Tariffs',date:'2024-03-05',text:'WASHINGTON – Synthetic fixture release about tariffs.\n\n“Synthetic tariffs testing words that are long enough to count as a quote,” Fixture said.',member:{bioguide_id:'Z000001'}},
  {url:'https://example.com/not-official',title:'Off-site fixture item',date:'2024-03-06',text:'Synthetic text',member:{bioguide_id:'Z000001'}},
  {url:'https://other.house.gov/news/b',title:'Another member fixture',date:'2024-03-07',text:'Synthetic text',member:{bioguide_id:'Z000002'}},
 ].map(r=>JSON.stringify(r)).join('\n');
 let calls=0;const request=async url=>{calls++;assert.match(String(url),/raw\.githubusercontent\.com\/dwillis\/congress-press\/main\/data\/2024\/2024-03\.jsonl$/);return new Response(lines);};
 const first=await archiveCandidates(member,{from:'2024-03-01',to:'2024-03-31'},5000,request);
 assert.deepEqual(monthsFor({from:'2024-03-01',to:'2024-03-31'}),['2024-03']);
 assert.equal(first.rows.length,1,'only the official-site release for this member');
 assert.equal(first.rows[0].url,'https://fixture.senate.gov/news/a');
 assert.equal(first.rows[0].evidence[0].kind,'member_quote');
 await archiveCandidates(member,{from:'2024-03-01',to:'2024-03-31'},5000,request);
 assert.equal(calls,1,'past months are not downloaded again');
});

test('Quote reader: name-before-verb attribution, other speakers excluded', async () => {
 const {extractEvidence}=await import('../lib/statement-text.ts');
 const m={name:'Example Fixture'};
 const q='“Synthetic words that are long enough to count as an attributable quotation here,”';
 assert.equal(extractEvidence(m,q+' Fixture said.').length,1);
 assert.equal(extractEvidence(m,q+' Sen. Example Fixture (R-Iowa) wrote.').length,1);
 assert.equal(extractEvidence(m,q+' said Fixture.').length,1);
 assert.equal(extractEvidence(m,q+' Other said.').length,0);
 assert.equal(extractEvidence(m,q+' Other and Fixture said.').length,0);
});

test('Topic matching: all meaningful words in any order and simple word forms', async () => {
 const {relevant}=await import('../lib/statement-text.ts');
 assert.ok(relevant('new protections for whistleblowers',['whistleblower protections']));
 assert.ok(relevant('the tariff on steel',['tariffs']));
 assert.ok(!relevant('The House voted',['housing']));
 assert.ok(!relevant('a border wall',['border security']));
});
