import {enrichMembers} from './member-metadata';
import {load} from 'cheerio';
import {members,saveMembers,metadata,setMetadata} from './db';
import {parseHouseRoster,parseSenateRoster} from './sync';
import {SENATE_ROSTER,HOUSE_ROSTER} from './source-config';
import {fetchOfficial} from './auto-fetch';
import type {Member} from './types';
export const HOUSE_DIRECTORY='https://www.house.gov/representatives';
const normal=(v:string)=>v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const district=(v:string)=>v.toLowerCase().includes('large')?'0':String(Number(v.replace(/\D/g,'')));
export function attachHouseWebsites(rows:Member[],html:string):Member[]{
 const $=load(html);const places=new Map<string,{url:string;name:string}>();
 $('table').each((_,table)=>{const state=$(table).find('caption').text().trim();$(table).find('tbody tr').each((_,row)=>{
  const cells=$(row).find('td');const anchor=cells.find('a[href]').first();const href=anchor.attr('href');
  if(href&&/^https?:\/\/[^/]+\.house\.gov(?:\/|$)/.test(href))places.set(normal(state)+':'+district(cells.first().text()),{url:href.replace(/^http:/,'https:'),name:anchor.text().trim()});
 });});
 return rows.map(m=>{const state=m.stateName||({DC:'District of Columbia'}[m.state])||new Intl.DisplayNames(['en'],{type:'region'}).of(m.state)||m.state;const entry=places.get(normal(state)+':'+district(m.district));const [family,given]=entry?.name.split(',')||[];const identity=Boolean(family&&given&&normal(m.name).includes(normal(family))&&normal(m.name).includes(normal(given.trim().split(/\s+/)[0])));return entry&&identity?{...m,url:entry.url,provenance:`${m.provenance}; official office link from ${HOUSE_DIRECTORY}`} :m;});
}
let directoryPromise:Promise<DirectoryStatus>|null=null;
export type DirectoryStatus={status:'ready'|'partial'|'stale'|'unavailable';checkedAt:string|null;message:string};
export async function ensureDirectory():Promise<DirectoryStatus>{
 const cached=metadata('directory:status') as DirectoryStatus|null;
 if(cached?.checkedAt&&Date.now()-Date.parse(cached.checkedAt)<(cached.status==='ready'&&metadata('directory:schema')===2?24*3600_000:60_000)&&members().length)return cached;
 const failure=metadata('directory:failure') as {at:string;message:string}|null;
 if(failure&&Date.now()-Date.parse(failure.at)<60_000)return {status:members().length?'stale':'unavailable',checkedAt:cached?.checkedAt||null,message:failure.message};
 if(directoryPromise)return directoryPromise;
 directoryPromise=(async()=>{
  try{
   const [senate,house,directory]=await Promise.allSettled([fetchOfficial(SENATE_ROSTER),fetchOfficial(HOUSE_ROSTER),fetchOfficial(HOUSE_DIRECTORY)]);
   const rows:Member[]=[];const failures:string[]=[];
   if(senate.status==='fulfilled'){try{rows.push(...parseSenateRoster(senate.value.body));}catch{failures.push('Senate roster');}}else failures.push('Senate roster');
   if(house.status==='fulfilled'){try{const parsed=parseHouseRoster(house.value.body);rows.push(...(directory.status==='fulfilled'?attachHouseWebsites(parsed,directory.value.body):parsed));}catch{failures.push('House roster');}}else failures.push('House roster');
   if(directory.status==='rejected')failures.push('House office links');
   if(!rows.length)throw Error('Both official rosters unavailable');
   const enriched=await enrichMembers(rows,house.status==='fulfilled'?house.value.body:undefined);saveMembers(enriched.rows);setMetadata('directory:enrichment',enriched.reports);const previous=metadata('directory:currentIds') as string[]|null;const retained=members().filter(m=>failures.includes(m.chamber==='Senate'?'Senate roster':'House roster')&&(!previous||previous.includes(m.id))).map(m=>m.id);setMetadata('directory:currentIds',[...new Set([...rows.map(m=>m.id),...retained])]);const status:DirectoryStatus={status:failures.length?'partial':'ready',checkedAt:new Date().toISOString(),message:failures.length?`Directory partially refreshed; unavailable: ${failures.join(', ')}. Existing profiles retained.`:'Official House and Senate rosters and office links refreshed automatically.'};
   setMetadata('directory:schema',2);setMetadata('directory:status',status);return status;
  }catch(error){console.error('Automatic official directory refresh failed',error);const message='Official directory could not be refreshed. '+(members().length?'Showing cached profiles.':'Please retry shortly; no member information was invented.');setMetadata('directory:failure',{at:new Date().toISOString(),message});return {status:members().length?'stale':'unavailable',checkedAt:cached?.checkedAt||null,message} as DirectoryStatus;}
 })().finally(()=>{directoryPromise=null;});return directoryPromise;
}
