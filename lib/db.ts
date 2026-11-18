import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import type { Member, Statement } from './types';
const path=resolve(process.env.DATABASE_PATH || './data/tracker.sqlite'); mkdirSync(dirname(path),{recursive:true});
const db=new DatabaseSync(path); db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS statements(id TEXT PRIMARY KEY, memberId TEXT NOT NULL REFERENCES members(id), url TEXT NOT NULL UNIQUE, payload TEXT NOT NULL);`);
export function members():Member[] { return (db.prepare('SELECT payload FROM members').all() as {payload:string}[]).map(r=>JSON.parse(r.payload)); }
export function statements():Statement[] { return (db.prepare('SELECT payload FROM statements').all() as {payload:string}[]).map(r=>JSON.parse(r.payload)).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)); }
export function saveMember(m:Member) { db.prepare('INSERT INTO members VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(m.id,JSON.stringify(m)); }
export function saveStatement(s:Statement) { return db.prepare('INSERT OR IGNORE INTO statements VALUES (?,?,?,?)').run(s.id,s.memberId,s.url,JSON.stringify(s)).changes; }
if(!members().length) {
 saveMember({id:'B001319',name:'Katie Britt',party:'Republican',state:'Alabama',district:'Statewide',chamber:'Senate',bio:'U.S. Senator for Alabama. This starter profile accompanies a historical 2024 communication; synchronize Congress.gov to refresh membership information.',image:'https://www.congress.gov/img/member/b001319_200.jpg',url:'https://www.britt.senate.gov/',updatedAt:'2026-11-17'});
 saveStatement({id:'britt-i10-2024',memberId:'B001319',title:'Britt attends event celebrating $550M federal investment in I-10 bridge project',body:'The senator’s office reported her attendance and remarks at a Department of Transportation event celebrating a $550 million grant for the Mobile River Bridge and Bayway project. This is an editorial summary; consult the original release for the full statement.',publishedAt:'2024-07-29',precision:'date',source:'Press release',url:'https://www.britt.senate.gov/news/press-releases/u-s-senator-katie-britt-attends-dot-event-celebrating-550m-federal-investment-in-i-10-mobile-river-bridge-and-bayway-project/',subject:'Infrastructure',verification:'Source checked',provenance:'Official Senate release; title and publication date checked against original on 2026-11-17. Source attribution does not verify policy claims.',retrievedAt:'2026-11-17T00:00:00Z'});
}
