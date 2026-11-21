import {load} from 'cheerio';
import {createHash} from 'node:crypto';
import {fetchOfficial,officeHost} from './auto-fetch';
import {members,metadata,setMetadata,saveStatement} from './db';
import {articleLinks,parseArticle,publicationDate,record,type Coverage,type SourceCheck} from './discovery';
import type {Statement} from './types';
// Deliberately small, disclosed concept vocabulary. This is not an AI model.
export function searchTerms(query:string):string[]{
 const q=query.trim().replace(/\s+/g,' ');const groups=[['energy','oil','electricity'],['oil','petroleum','crude'],['iran','iranian','tehran'],['healthcare','health care','medicaid']];const group=groups.find(g=>g.includes(q.toLowerCase()));return [q,...(group||[]).filter(t=>t.toLowerCase()!==q.toLowerCase())].slice(0,3);
}
export function matchPosition(text:string,terms:string[]){const positions=terms.map(t=>text.search(new RegExp('\\b'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i'))).filter(i=>i>=0);return positions.length?Math.min(...positions):-1;}
export function relevantText(text:string,terms:string[]){return matchPosition(text,terms)>=0;}
export function searchForm(html:string,base:string,term:string):string|null{
 const $=load(html);for(const el of $('form').toArray()){const f=$(el);if((f.attr('method')||'get').toLowerCase()!=='get')continue;const input=f.find('input[name]').toArray().find(e=>/^(s|search_api_fulltext|search|query|keys|q)$/.test($(e).attr('name')||''));if(!input)continue;try{const url=new URL(f.attr('action')||base,base);if(officeHost(url.href)!==officeHost(base)||url.protocol!=='https:')continue;url.searchParams.set($(input).attr('name')!,term);return url.href;}catch{}}return null;
}
const flights=new Map<string,Promise<{statements:Statement[];coverage:Coverage;terms:string[]}>>();
export async function searchCommunications(id:string,query:string,refresh=false){
 const member=members().find(m=>m.id===id);if(!member)throw Error('Member unavailable');
 const key='subject:'+id+':'+createHash('sha256').update(query.trim().toLowerCase()).digest('hex');const old=metadata(key);
 if(old&&!refresh&&Date.now()-Date.parse(old.coverage.finishedAt)<(old.coverage.status==='failed'?60_000:15*60_000))return {...old,coverage:{...old.coverage,cached:true}};
 if(flights.has(key))return flights.get(key)!;if(flights.size>=3)throw Error('Search capacity reached; retry shortly');
 const run=(async()=>{
 const terms=searchTerms(query);const startedAt=new Date().toISOString();const deadline=AbortSignal.timeout(45000);const checks:SourceCheck[]=[];const results=new Map<string,Statement>();let skipped=0;
 const read=async(url:string,kind:string)=>{try{return await fetchOfficial(url,deadline);}catch(e){checks.push({url,kind,status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});return null;}};
 try{
  const home=await read(member.url,'Office website');if(!home)throw Error('Office homepage unavailable; subject discovery could not start.');
  const $=load(home.body);const apiLink=$('link[rel="https://api.w.org/"]').attr('href');let searched=false;
  if(apiLink||/wp-content\//.test(home.body)){
   const base=new URL(apiLink||'/wp-json/',home.url).href;if(officeHost(base)!==officeHost(home.url))throw Error('External publication API excluded');
   const types=await read(new URL('wp/v2/types',base.endsWith('/')?base:base+'/').href,'Publication type discovery');
   if(types){try{const entries=Object.entries(JSON.parse(types.body)).filter(([key,v]:[string,any])=>/press|release|^post$|^news$/.test(key)&&v.rest_base).sort(([a],[b])=>(/press|release/.test(a)?0:1)-(/press|release/.test(b)?0:1)).slice(0,2);
    for(const [,v] of entries){for(const term of terms){if(deadline.aborted)break;const url=new URL('wp/v2/'+(v as any).rest_base,base.endsWith('/')?base:base+'/');url.search=new URLSearchParams({search:term,per_page:'30',orderby:'date',order:'desc'}).toString();const doc=await read(url.href,'Subject publication API');if(!doc)continue;const rows=JSON.parse(doc.body);if(!Array.isArray(rows))throw Error('Unsupported search response');searched=true;let found=0;for(const item of rows){const date=publicationDate(item.date_gmt?item.date_gmt+'Z':item.date||'');const title=load(String(item.title?.rendered||'')).text();const full=load(String(item.content?.rendered||item.excerpt?.rendered||'')).text().replace(/\s+/g,' ').trim();if(!date||!title||!item.link||officeHost(item.link)!==officeHost(home.url)){skipped++;continue;}if(!relevantText(title+' '+full,terms))continue;const at=Math.max(0,matchPosition(full,terms));const start=at>500?Math.max(0,full.indexOf(' ',Math.max(0,at-180))+1):0;const row=record(member,item.link,title,full.slice(start),date,'official subject-search API');if(/^\d{4}-\d{2}-\d{2}T/.test(item.date||''))row.publicationDay=item.date.slice(0,10);if(start)row.body='… '+row.body;results.set(row.url,row);found++;}
    checks.push({url:doc.url,kind:'Subject publication API',status:found?'ok':'empty',found,message:`Searched “${term}” across the publisher archive; first 30 matches, newest first. Additional matches may exist.`});}
    }
   }catch{checks.push({url:types.url,kind:'Subject publication API',status:'failed',found:0,message:'Unsupported API search response; attempting public search form.'});}}
  }
  if(!searched&&!deadline.aborted){const candidates=new Set<string>();for(const term of terms){const url=searchForm(home.body,home.url,term);if(!url)continue;const doc=await read(url,'Public office search');if(!doc)continue;searched=true;const links=articleLinks(doc.body,doc.url);links.forEach(u=>candidates.add(u));checks.push({url:doc.url,kind:'Public office search',status:links.length?'ok':'empty',found:links.length,message:`Public search for “${term}”; first result page only. Only dated communications are retained.`});}
   const links=[...candidates].slice(0,24);for(let i=0;i<links.length&&!deadline.aborted;i+=3)await Promise.all(links.slice(i,i+3).map(async u=>{const doc=await read(u,'Matching publication');if(!doc)return;const row=parseArticle(member,doc.url,doc.body);if(row){results.set(row.url,row);checks.push({url:doc.url,kind:'Matching publication',status:'ok',found:1,message:'Dated publication retrieved from publisher search results; excerpt may precede the matched passage.'});}else skipped++;}));
  }
  if(!searched)checks.push({url:home.url,kind:'Subject discovery',status:'failed',found:0,message:'No supported public archive search was available. Stored recent records were not substituted for a subject search.'});
 }catch(e){checks.push({url:member.url,kind:'Subject discovery',status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});}
 const statements=[...results.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));for(const row of statements)saveStatement(row);
 const coverage:Coverage={memberId:id,status:checks.some(c=>c.status==='failed')?(statements.length?'partial':'failed'):'complete',startedAt,finishedAt:new Date().toISOString(),checks,retrieved:statements.length,skipped,cached:false,scope:`Subject search of this member’s official office archive. Terms: ${terms.join(', ')}. Rule-based concept expansion, not AI. Up to 30 matches per term/type or 24 dated search-result pages; 45-second limit. Not exhaustive. Social media, interviews, committees and Congressional Record not searched.`};
 coverage.lastSuccessfulAt=checks.some(c=>c.status==='ok'||c.status==='empty')?coverage.finishedAt:(metadata('discovery:'+id) as Coverage|null)?.lastSuccessfulAt||null;
 const report={statements,coverage,terms};setMetadata(key,report);setMetadata('discovery:'+id,coverage);return report;
 })().finally(()=>flights.delete(key));flights.set(key,run);return run;
}
