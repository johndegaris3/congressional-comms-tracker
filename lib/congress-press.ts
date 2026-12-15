// Congress Press archive: press releases from every member's official website, collected daily
// by Derek Willis (University of Maryland) and published on GitHub under the MIT license.
// https://github.com/dwillis/congress-press  — data/YYYY/YYYY-MM.jsonl, one release per line,
// keyed by the same Bioguide IDs this app uses.
//
// Why: searching 537 differently built office websites live, through each site's own weak search
// box, misses most relevant releases. This archive gives the app the full text up front.
//
// How: each month is downloaded once (10–20 MB), split into small per-member files beside the
// database, and searches read only the selected member's files. Recent months refresh every 6 hours.
import {mkdirSync,readFileSync,writeFileSync,existsSync,renameSync,statSync,rmSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {record,publicationDate} from './discovery';
import {attachEvidence} from './statement-text';
import type {DateRange} from './date-range';
import type {Member,Statement} from './types';

export const PRESS_ARCHIVE='https://github.com/dwillis/congress-press';
const DATA_ROOT='https://raw.githubusercontent.com/dwillis/congress-press/main/data';
const MAX_MONTH_BYTES=80_000_000;
const DEFAULT_MONTHS=12;   // searched when no dates are given
const MAX_MONTHS=36;       // cap for an explicit date range
const REFRESH_MS=6*3600_000;

type Raw={url?:string;title?:string;date?:string|null;text?:string;domain?:string;member?:{bioguide_id?:string}|null};
export type MonthStatus={month:string;status:'ok'|'failed'|'pending';message:string};

const folder=()=>join(dirname(resolve(process.env.DATABASE_PATH||'./data/tracker.sqlite')),'congress-press');
const pad=(n:number)=>String(n).padStart(2,'0');
const current=()=>{const d=new Date();return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}`;};

/** Months to search, newest first. */
export function monthsFor(range:DateRange,today=new Date()):string[]{
 const end=range.to?new Date(range.to+'T00:00:00Z'):today;
 const start=range.from?new Date(range.from+'T00:00:00Z'):new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-(DEFAULT_MONTHS-1),1));
 const out:string[]=[];let y=end.getUTCFullYear(),m=end.getUTCMonth();
 while(out.length<MAX_MONTHS&&(y>start.getUTCFullYear()||(y===start.getUTCFullYear()&&m>=start.getUTCMonth()))){
  if(y<2001)break;out.push(`${y}-${pad(m+1)}`);m--;if(m<0){m=11;y--;}
 }
 return out;
}

function fresh(month:string){
 const marker=join(folder(),month,'.complete');if(!existsSync(marker))return false;
 const d=new Date();const previous=`${d.getUTCMonth()===0?d.getUTCFullYear()-1:d.getUTCFullYear()}-${pad(d.getUTCMonth()===0?12:d.getUTCMonth())}`;
 const recent=month>=previous; // the current and previous month still receive new releases
 return !recent||Date.now()-statSync(marker).mtimeMs<REFRESH_MS;
}

const downloads=new Map<string,Promise<void>>();
/** Download one month once and split it per member. Safe to call repeatedly and concurrently. */
export function ensureMonth(month:string,request:typeof fetch=fetch):Promise<void>{
 if(fresh(month))return Promise.resolve();
 const running=downloads.get(month);if(running)return running;
 const job=(async()=>{
  const [y]=month.split('-');
  const r=await request(`${DATA_ROOT}/${y}/${month}.jsonl`,{signal:AbortSignal.timeout(120_000),cache:'no-store'});
  if(r.status===404&&month>=current()){mkdirSync(join(folder(),month),{recursive:true});writeFileSync(join(folder(),month,'.complete'),'');return;} // not published yet
  if(!r.ok)throw Error(`Congress Press returned HTTP ${r.status} for ${month}`);
  if(Number(r.headers.get('content-length'))>MAX_MONTH_BYTES)throw Error('Congress Press month file too large');
  const body=await r.text();if(body.length>MAX_MONTH_BYTES)throw Error('Congress Press month file too large');
  const byMember=new Map<string,string[]>();
  for(const line of body.split('\n')){if(!line.trim())continue;try{const row=JSON.parse(line) as Raw;const id=row.member?.bioguide_id;
   if(id&&/^[A-Z]\d{6}$/.test(id)&&row.url&&row.title&&row.text){(byMember.get(id)||byMember.set(id,[]).get(id)!).push(JSON.stringify({url:row.url,title:row.title,date:row.date,text:row.text,domain:row.domain}));}}catch{/* skip a malformed line */}}
  const dir=join(folder(),month);const tmp=dir+'.partial-'+process.pid;mkdirSync(tmp,{recursive:true});
  for(const [id,rows] of byMember)writeFileSync(join(tmp,id+'.jsonl'),rows.join('\n'));
  writeFileSync(join(tmp,'.complete'),'');
  // Swap in the new month whole, so a search never reads a half-written month.
  // (These are the app's own downloaded copies, not research records; the old copy is discarded.)
  const old=dir+'.old-'+Date.now();if(existsSync(dir))renameSync(dir,old);
  renameSync(tmp,dir);if(existsSync(old))rmSync(old,{recursive:true,force:true});
 })().finally(()=>downloads.delete(month));
 downloads.set(month,job);return job;
}

/** Turn archive rows into the app's Statement records, with quotes extracted the usual way. */
export function memberReleases(member:Member,month:string):Statement[]{
 const file=join(folder(),month,member.id+'.jsonl');if(!existsSync(file))return [];
 const out:Statement[]=[];
 for(const line of readFileSync(file,'utf8').split('\n')){try{
  const raw=JSON.parse(line) as Raw;const date=publicationDate(String(raw.date||''));if(!date||!raw.url||!raw.title||!raw.text)continue;
  const url=new URL(raw.url);if(!/(?:^|\.)(?:house|senate)\.gov$/i.test(url.hostname))continue; // official office sites only
  url.protocol='https:';
  const text=raw.text.replace(/\r/g,'').split(/\n{2,}/).map(p=>p.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n\n');
  const row=attachEvidence(record(member,url.href,raw.title,text,date,'Congress Press archive'),member,text,'office');
  row.publisher=url.hostname.replace(/^www\./,'');
  row.provenance=`Press release from the member's official website (${url.href}), collected by the Congress Press archive (${PRESS_ARCHIVE}).`;
  out.push(row);
 }catch{/* skip */}}
 return out;
}

/**
 * Candidate releases for a member, newest month first. Waits for downloads up to `waitMs`; months
 * still downloading keep going in the background so the next search is faster.
 */
export async function archiveCandidates(member:Member,range:DateRange,waitMs=30_000,request:typeof fetch=fetch):Promise<{rows:Statement[];months:MonthStatus[]}>{
 const months=monthsFor(range);const status=new Map<string,MonthStatus>();
 const jobs=months.map(m=>ensureMonth(m,request).then(()=>{status.set(m,{month:m,status:'ok',message:'Archive month available.'});},e=>{status.set(m,{month:m,status:'failed',message:e instanceof Error?e.message:'Unavailable'});}));
 await Promise.race([Promise.all(jobs),new Promise(r=>setTimeout(r,waitMs))]);
 const rows:Statement[]=[];
 for(const m of months){const s=status.get(m);if(s?.status==='ok')rows.push(...memberReleases(member,m));else if(!s)status.set(m,{month:m,status:'pending',message:'Still downloading; included in later searches.'});}
 return {rows,months:months.map(m=>status.get(m)!)};
}
