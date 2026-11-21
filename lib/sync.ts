import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { decodeHTML } from 'entities';
import { members, saveMember, saveMembers, saveStatement, setMetadata } from './db';
import { randomUUID } from 'node:crypto';
import type { Member } from './types';
import { officialFetch, officialUrl } from './official-fetch';
import { SENATE_ROSTER, HOUSE_ROSTER, DEFAULT_PRESS_APIS } from './source-config';
export { officialFetch } from './official-fetch';
const array = <T,>(v:T|T[]|undefined):T[] => v === undefined ? [] : Array.isArray(v) ? v : [v];
const text = (v:unknown) => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
const clean = (v:unknown) => decodeHTML(text(v).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
const party = (v:string) => ({R:'Republican',D:'Democratic',I:'Independent'}[v] || v || 'Unavailable');
const xml = (body:string) => { if (XMLValidator.validate(body)!==true) throw new Error('Official source did not return valid XML'); return new XMLParser({ignoreAttributes:false,parseTagValue:false,processEntities:false}).parse(body); };
function profile(id:string, name:string, affiliation:string, state:string, district:string, chamber:string, url:string, provenance:string):Member {
 return {id, name, party:party(affiliation), state, district, chamber, url, image:`https://www.congress.gov/img/member/${id.toLowerCase()}_200.jpg`, bio:'Narrative biography unavailable from the roster. Consult the official profile for biographical information and service history.', updatedAt:new Date().toISOString(), provenance};
}
export function parseSenateRoster(body:string):Member[] {
 const source=xml(body).contact_information;
 if(!source)throw new Error('Unexpected Senate roster format');
 const rows=array<any>(source.member).filter(m=>/^[A-Z]\d{6}$/.test(text(m.bioguide_id))).map(m=>profile(text(m.bioguide_id),[text(m.first_name).split(',')[0],text(m.last_name),...text(m.first_name).split(',').slice(1).map(s=>s.trim())].filter(Boolean).join(' '),text(m.party),text(m.state),'Statewide','Senate',text(m.website)||`https://www.congress.gov/member/${m.bioguide_id}`,`Official Senate roster: ${SENATE_ROSTER}`));
 if(!rows.length)throw new Error('Senate roster contained no valid member profiles'); return rows;
}
export function parseHouseRoster(body:string):Member[] {
 const root=xml(body).MemberData;
 if(!root?.members)throw new Error('Unexpected House roster format');
 const rows=array<any>(root.members.member).map(m=>m['member-info']).filter(m=>m&&/^[A-Z]\d{6}$/.test(text(m.bioguideID))).map(m=>({...profile(text(m.bioguideID),text(m['official-name'])||text(m.namelist),text(m.party),text(m.state?.['@_postal-code'])||text(m.state?.['state-fullname']),text(m.district),'House',`https://www.congress.gov/member/${m.bioguideID}`,`Official House Clerk roster (${text(root['@_publish-date'])}): ${HOUSE_ROSTER}`),stateName:text(m.state?.['state-fullname'])}));
 if(!rows.length)throw new Error('House roster contained no valid member profiles'); return rows;
}
export async function syncRosters(){
 // Fetch and validate both rosters before an atomic write. A source outage preserves existing records.
 const [senate,house]=await Promise.all([officialFetch(SENATE_ROSTER),officialFetch(HOUSE_ROSTER)]);
 const rows=[...parseSenateRoster(senate),...parseHouseRoster(house)]; saveMembers(rows); return rows.length;
}
export async function syncMembers(){
 if(!process.env.CONGRESS_API_KEY)throw new Error('Congress.gov key missing. Use Import official rosters, which does not need an API key.');
 const rows:Member[]=[];
 for(let offset=0;offset<1000;offset+=250){
  const u=new URL('https://api.congress.gov/v3/member');u.search=new URLSearchParams({api_key:process.env.CONGRESS_API_KEY,format:'json',currentMember:'true',limit:'250',offset:String(offset)}).toString();
  const data=JSON.parse(await officialFetch(u.toString()));if(!Array.isArray(data.members))throw new Error('Unexpected Congress.gov response');
  for(const m of data.members){const item=profile(m.bioguideId,m.name,m.partyName||'Unavailable',m.state||'Unavailable',m.district===undefined?'Statewide':String(m.district),m.terms?.item?.at(-1)?.chamber||'Unavailable',`https://www.congress.gov/member/${m.bioguideId}`,'Congress.gov current-member API');item.image=m.depiction?.imageUrl||''; rows.push(item);}
  if(data.members.length<250)break;
 }
 if(!rows.length)throw new Error('Congress.gov returned no members');saveMembers(rows);return rows.length;
}
export function normalizePressArticle(item:any, memberId:string, feedUrl:string, subject='Uncategorized') {
 const link=officialUrl(text(item.link));const feed=officialUrl(feedUrl);
 if(link.hostname!==feed.hostname)throw new Error('Press release links must belong to the configured office');
 const date=text(item.date_gmt);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(date)||isNaN(Date.parse(date+'Z')))throw new Error('Press release has no valid UTC publication time');
 const title=clean(item.title?.rendered);if(!title)throw new Error('Press release title unavailable');
 // Keep a short attributed excerpt; do not label it a verbatim member quotation.
 const excerpt=clean(item.excerpt?.rendered)||clean(item.content?.rendered);
 const body=excerpt?`Official publication excerpt: ${excerpt.slice(0,1200)}${excerpt.length>1200?'…':''}`:'Publication text unavailable. Consult the original source.';
 return {id:randomUUID(),memberId,title,body,publishedAt:new Date(date+'Z').toISOString(),precision:'time' as const,source:'Press release',url:link.href,subject,verification:'Official API',provenance:`Retrieved from the office’s public WordPress press-release API: ${feedUrl}. Office publication, not independent fact-checking. Excerpt may contain staff narrative.`,retrievedAt:new Date().toISOString()};
}
export async function syncPressApis(){
 const feeds=process.env.OFFICIAL_PRESS_APIS_JSON?JSON.parse(process.env.OFFICIAL_PRESS_APIS_JSON):DEFAULT_PRESS_APIS;
 if(!Array.isArray(feeds)||!feeds.length)throw new Error('No office is selected. Configure OFFICIAL_PRESS_APIS_JSON with an explicitly chosen member and that office’s official press-release API.');
 let count=0;let scanned=0;let skipped=0;const errors:string[]=[];
 for(const f of feeds){try{
  if(!members().some(m=>m.id===f.memberId))throw new Error('Import the member roster first');
  const data=JSON.parse(await officialFetch(f.url));if(!Array.isArray(data)||!data.length)throw new Error('Official API returned no publications');
  for(const item of data){scanned++;try{count+=Number(saveStatement(normalizePressArticle(item,f.memberId,f.url,f.subject)));}catch{skipped++;}}
 }catch(e){errors.push(`${f.memberId}: ${e instanceof Error?e.message:'Import failed'}`);}}
 return {count,scanned,skipped,errors};
}
export async function syncFeeds(){
 const feeds=JSON.parse(process.env.OFFICIAL_FEEDS_JSON||'[]') as {memberId:string;url:string;subject?:string}[];
 if(!Array.isArray(feeds)||!feeds.length)throw new Error('No RSS/Atom feeds configured. Configure an explicitly selected office in OFFICIAL_FEEDS_JSON.');
 let count=0;let scanned=0;let skipped=0;const errors:string[]=[];
 for(const f of feeds){try{
  if(!members().some(m=>m.id===f.memberId))throw new Error('Member not found');
  const parsed=xml(await officialFetch(f.url));const raw=parsed.rss?.channel?.item||parsed.feed?.entry;
  if(!raw)throw new Error('Feed returned no items (some office feeds omit custom press-release types)');
  for(const item of array<any>(raw)){scanned++;try{
   const link=typeof item.link==='string'?item.link:array<any>(item.link).find(l=>!l['@_rel']||l['@_rel']==='alternate')?.['@_href'];
   if(!link)throw new Error('Missing source URL');const url=officialUrl(new URL(link,f.url).href);
   if(url.hostname!==new URL(f.url).hostname)throw new Error('Unexpected source host');
   const date=text(item.pubDate||item.published||item.updated);if(!date||isNaN(Date.parse(date)))throw new Error('Missing publication date');
   const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(date);
   const title=clean(item.title);if(!title)throw new Error('Missing title');
   count+=Number(saveStatement({id:randomUUID(),memberId:f.memberId,title:title.slice(0,400),body:clean(typeof item.description==='string'?item.description:item.summary?.['#text']||item.summary||item.content?.['#text']||item.content).slice(0,1200)||'Text unavailable. Consult original source.',publishedAt:dateOnly?date:new Date(date).toISOString(),precision:dateOnly?'date':'time',source:'Press release',url:url.href,subject:f.subject||'Uncategorized',verification:'Official feed',provenance:`Imported from official feed: ${f.url}. Member attribution follows administrator configuration; claims not independently fact-checked.`,retrievedAt:new Date().toISOString()}));
  }catch{skipped++;}}
 }catch(e){errors.push(`${f.memberId}: ${e instanceof Error?e.message:'Feed failed'}`);}}
 return {count,scanned,skipped,errors};
}
export function recordImport(kind:string,message:string){setMetadata('lastImport',{kind,message,at:new Date().toISOString()});}
