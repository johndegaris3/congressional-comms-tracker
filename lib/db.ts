import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Member, Statement } from './types';

// No filesystem writes at module load: Next imports route modules in parallel at build time.
const cache = globalThis as typeof globalThis & { trackerDatabases?: Map<string, DatabaseSync> };
function insertMember(db: DatabaseSync, m: Member) {
 return db.prepare('INSERT INTO members VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(m.id, JSON.stringify(m));
}
function insertStatement(db: DatabaseSync, s: Statement) {
 return db.prepare('INSERT OR IGNORE INTO statements VALUES (?,?,?,?)').run(s.id, s.memberId, s.url, JSON.stringify(s)).changes;
}
export function database(): DatabaseSync {
 const path = resolve(process.env.DATABASE_PATH || './data/tracker.sqlite');
 cache.trackerDatabases ??= new Map();
 const existing = cache.trackerDatabases.get(path);
 if (existing) return existing;
 mkdirSync(dirname(path), {recursive: true});
 const db = new DatabaseSync(path);
 try {
  // Set the wait BEFORE WAL/schema changes, which also contend for a write lock.
  db.exec(`PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
   BEGIN IMMEDIATE;
   CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS statements(id TEXT PRIMARY KEY, memberId TEXT NOT NULL REFERENCES members(id), url TEXT NOT NULL UNIQUE, payload TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS app_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  // A new workspace starts empty. Office selection and source configuration are explicit.
  // Schema initialization never deletes or replaces existing research records.
  db.exec('COMMIT');
  cache.trackerDatabases.set(path, db);
  return db;
 } catch (error) {
  try { db.exec('ROLLBACK'); } catch {}
  db.close();
  throw error;
 }
}
export function members(): Member[] {
 return (database().prepare('SELECT payload FROM members').all() as {payload: string}[]).map(r => JSON.parse(r.payload)).sort((a,b) => a.name.localeCompare(b.name));
}
export function statements(): Statement[] {
 return (database().prepare('SELECT payload FROM statements').all() as {payload: string}[]).map(r => JSON.parse(r.payload)).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt));
}
export function saveMember(m: Member) { return insertMember(database(), m); }
export function saveMembers(rows: Member[]) {
 const db = database(); db.exec('BEGIN IMMEDIATE');
 try { for (const m of rows) insertMember(db, m); db.exec('COMMIT'); }
 catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function saveStatement(s: Statement) { return insertStatement(database(), s); }
export function setMetadata(key: string, value: unknown) { database().prepare('INSERT INTO app_meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value)); }
export function metadata(key: string) { const row = database().prepare('SELECT value FROM app_meta WHERE key=?').get(key) as {value:string}|undefined; return row ? JSON.parse(row.value) : null; }
export function snapshot() {
 const db = database(); db.exec('BEGIN');
 try { const result = {members: members(), statements: statements(), lastImport: metadata('lastImport')}; db.exec('COMMIT'); return result; }
 catch (error) { db.exec('ROLLBACK'); throw error; }
}

export function discoveryReports() { return (database().prepare("SELECT value FROM app_meta WHERE key LIKE 'discovery:%'").all() as {value:string}[]).map(r=>JSON.parse(r.value)); }

// Re-fetching enriches only the app's own automatic records. Explicit/manual research is preserved.
export function saveRetrievedStatement(s:Statement){
 const db=database();const existing=db.prepare('SELECT payload FROM statements WHERE url=?').get(s.url) as {payload:string}|undefined;
 if(!existing)return insertStatement(db,s);
 const old=JSON.parse(existing.payload) as Statement;
 if(old.memberId===s.memberId&&old.id===s.id&&old.provenance.startsWith('Automatically retrieved from')){
  return db.prepare('UPDATE statements SET payload=? WHERE id=?').run(JSON.stringify({...s,firstRetrievedAt:old.firstRetrievedAt||old.retrievedAt}),old.id).changes;
 }
 return 0;
}
