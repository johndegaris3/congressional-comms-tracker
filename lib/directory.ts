import {retrieveCongressMembers} from './congress-directory';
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
export async function ensureDirectory(force=false):Promise<DirectoryStatus>{
 const cached=metadata('directory:status') as DirectoryStatus|null;
 if(!force&&cached?.checkedAt&&Date.now()-Date.parse(cached.checkedAt)<(cached.status==='ready'&&metadata('directory:schema')===3?24*3600_000:60_000)&&members().length)return cached;
 const failure=metadata('directory:failure') as {at:string;message:string}|null;
 if(!force&&failure&&Date.now()-Date.parse(failure.at)<60_000)return {status:members().length?'stale':'unavailable',checkedAt:cached?.checkedAt||null,message:failure.message};
 if(directoryPromise)return directoryPromise;
 directoryPromise=(async()=>{
  try{
   let rows:Member[]=[];const failures:string[]=[];let primary=false;
   try{const result=await retrieveCongressMembers();rows=result.rows;primary=true;if(result.failedDetails)failures.push(`${result.failedDetails} Congress.gov detail requests (list data retained)`);}catch{failures.push('Congress.gov API unavailable or incomplete; using official roster backup');}
   // These publications supplement metadata; they never replace a successful API roster.
   const [house,senate,directory]=await Promise.allSettled([fetchOfficial(HOUSE_ROSTER),primary?Promise.resolve(null):fetchOfficial(SENATE_ROSTER),primary?Promise.resolve(null):fetchOfficial(HOUSE_DIRECTORY)]);
   if(!primary){
    if(senate.status==='fulfilled'&&senate.value){try{rows.push(...parseSenateRoster(senate.value.body));}catch{failures.push('Senate roster');}}else failures.push('Senate roster');
    if(house.status==='fulfilled'){try{const parsed=parseHouseRoster(house.value.body);rows.push(...(directory.status==='fulfilled'&&directory.value?attachHouseWebsites(parsed,directory.value.body):parsed));}catch{failures.push('House roster');}}else failures.push('House roster');
    if(directory.status==='rejected')failures.push('House office links');
   }
   if(!rows.length)throw Error('Congress.gov and official roster backups unavailable');
   const enriched=await enrichMembers(rows,house.status==='fulfilled'?house.value.body:undefined);
   if(primary&&house.status==='rejected')failures.push('House committee assignments');
   const apiRoles=new Map(rows.filter(m=>m.leadership?.length).map(m=>[m.id,m.leadership!]));
   enriched.rows=enriched.rows.map(m=>({...m,leadership:[...new Set([...(m.leadership||[]),...(apiRoles.get(m.id)||[])])]}));
   saveMembers(enriched.rows);setMetadata('directory:enrichment',[{url:'https://api.congress.gov/v3/member?currentMember=true',status:primary?'ok':'failed',checkedAt:primary?new Date().toISOString():null,message:primary?'Current membership, Bioguide identifiers, portraits, office URLs and available leadership from Congress.gov. Committees and additional leadership use official chamber publications.':'Congress.gov failed; official chamber roster backup used.'},...enriched.reports]);
   const previous=metadata('directory:currentIds') as string[]|null;const retained=primary?[]:members().filter(m=>failures.includes(m.chamber==='Senate'?'Senate roster':'House roster')&&(!previous||previous.includes(m.id))).map(m=>m.id);
   setMetadata('directory:currentIds',[...new Set([...rows.map(m=>m.id),...retained])]);
   const status:DirectoryStatus={status:failures.length?'partial':'ready',checkedAt:new Date().toISOString(),message:failures.length?`Directory refreshed with limitations: ${failures.join(', ')}.`:'Congress.gov current-member directory refreshed; committee and supplemental leadership metadata from official House/Senate publications.'};
   setMetadata('directory:schema',3);setMetadata('directory:status',status);return status;
  }catch(error){console.error('Automatic official directory refresh failed',error);const message='Official directory could not be refreshed. '+(members().length?'Showing cached profiles.':'Please retry shortly; no member information was invented.');setMetadata('directory:failure',{at:new Date().toISOString(),message});return {status:members().length?'stale':'unavailable',checkedAt:cached?.checkedAt||null,message} as DirectoryStatus;}
 })().finally(()=>{directoryPromise=null;});return directoryPromise;
}
