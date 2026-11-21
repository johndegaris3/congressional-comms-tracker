import {officialUrl} from './official-fetch';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';
import {fetchOfficial,officeHost} from './auto-fetch';
import {members,metadata,setMetadata,saveRetrievedStatement} from './db';
import {articleLinks,parseArticle,publicationDate,record,type Coverage,type SourceCheck} from './discovery';
import {articleBody,attachEvidence,evidenceFor,termsFor,relevant} from './statement-text';
import {committeeSources} from './committee-sources';
import type {Statement,Member} from './types';
export const searchTerms=termsFor;
export const relevantText=relevant;
export function matchPosition(text:string,terms:string[]){return terms.reduce((n,t)=>{const i=text.toLowerCase().indexOf(t.toLowerCase());return i<0?n:n<0?i:Math.min(n,i);},-1);}
export function searchForm(html:string,base:string,term:string):string|null{
 const $=load(html);for(const el of $('form').toArray()){const f=$(el);if((f.attr('method')||'get').toLowerCase()!=='get')continue;const input=f.find('input[name]').toArray().find(e=>/^(s|search_api_fulltext|search|query|keys|q)$/.test($(e).attr('name')||''));if(!input)continue;
  try{const url=new URL(f.attr('action')||base,base);if(officeHost(url.href)!==officeHost(base)||url.protocol!=='https:')continue;url.searchParams.set($(input).attr('name')!,term);return url.href;}catch{}
 }return null;
}
export function nextPage(html:string,base:string):string|null{
 const $=load(html);const links=$('a[rel="next"],.pager__item--next a,a[title="Go to next page"],a[aria-label="Next page"],.next.page-numbers').toArray();
 const generic=$('a[href]').toArray().filter(e=>/^(next(?: page)?|next\s*›|›|older posts)\s*$/i.test($(e).text().trim()));
 for(const e of [...links,...generic])try{const u=new URL($(e).attr('href')!,base);if(u.protocol==='https:'&&officeHost(u.href)===officeHost(base)&&u.href!==base&&!u.username&&!u.password)return u.href;}catch{}return null;
}
type Report={statements:Statement[];coverage:Coverage;terms:string[];next:Record<string,string>};
const flights=new Map<string,Promise<Report>>();
export async function searchCommunications(id:string,query:string,refresh=false,page=1):Promise<Report>{
 const member=members().find(m=>m.id===id);if(!member)throw Error('Member unavailable');
 const queryKey='subject:v7:'+id+':'+createHash('sha256').update(query.trim().toLowerCase()).digest('hex');const key=queryKey+':'+page;
 const old=metadata(key) as Report|null;if(old&&!refresh&&Date.now()-Date.parse(old.coverage.finishedAt)<(old.coverage.status==='failed'?60000:900000))return {...old,coverage:{...old.coverage,cached:true}};
 if(flights.has(key))return flights.get(key)!;if(flights.size>=4)throw Error('Source retrieval is busy; retry shortly');
 const run=collect(member,query,queryKey,page).finally(()=>flights.delete(key));flights.set(key,run);const report=await run;setMetadata(key,report);setMetadata('discovery:'+id,report.coverage);return report;
}
async function collect(member:Member,query:string,queryKey:string,page:number):Promise<Report>{
 const terms=termsFor(query);const startedAt=new Date().toISOString();const deadline=AbortSignal.timeout(55000);const checks:SourceCheck[]=[];const results=new Map<string,Statement>();const next:Record<string,string>={};let skipped=0,more=false,limited=false,requests=0;
 const previous=page>1?metadata(queryKey+':'+(page-1)) as Report|null:null;
 let retries=0;
 async function read(url:string,kind:string){requests++;try{return await fetchOfficial(url,deadline);}catch(e){
  if(e instanceof Error&&e.name==='TimeoutError'&&!deadline.aborted&&retries<2&&Date.now()-Date.parse(startedAt)<35000){retries++;requests++;try{const doc=await fetchOfficial(url,deadline);checks.push({url,kind:'Request retry',status:'ok',found:0,message:'A transient timeout recovered on one retry.'});return doc;}catch{}}
  checks.push({url,kind,status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});return null;
 }}
 function accept(row:Statement,role:'office'|'committee'){
  const text=row.fullText||row.body;
  // Publisher search engines can stem housing into House. Always validate retrieved body text ourselves.
  if(!relevant(text,terms))return false;
  if(role==='committee'){
   const family=member.name.replace(/,/g,'').split(/\s+/).filter(t=>!/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(t)).at(-1)!;
   if(!relevant(text,[family]))return false;
   if(!(row.evidence||[]).some(e=>relevant(e.text,terms)))return false;
  }
  const evidence=evidenceFor(row,terms);if(!evidence.length)return false;
  results.set(row.url,{...row,evidence,sourceRole:role});return true;
 }
 async function website(url:string,role:'office'|'committee'){
  if(deadline.aborted){limited=true;return;}
  const home=await read(url,role==='office'?'Office website':'Committee website');if(!home)return;
  const $=load(home.body);let apiSucceeded=false,apiMatches=0,apiAvailable=false;
  const apiLink=$('link[rel="https://api.w.org/"]').attr('href');
  if(apiLink||/wp-content\//.test(home.body)){
   const api=new URL(apiLink||'/wp-json/',home.url);if(officeHost(api.href)!==officeHost(home.url))return;
   if(!api.pathname.endsWith('/'))api.pathname+='/';
   const types=await read(new URL('wp/v2/types',api).href,'Publication type discovery');
   if(types)try{
    const entries=Object.entries(JSON.parse(types.body)).filter(([k,v]:[string,any])=>/press|release|^post$|^news$/.test(k)&&v.rest_base).sort(([a],[b])=>(/press|release/.test(a)?0:1)-(/press|release/.test(b)?0:1)||a.localeCompare(b)).slice(0,2);
    if(page>1&&entries.length)apiAvailable=true;
    for(const [,raw] of entries){const type=raw as any;for(const term of role==='committee'?[member.name.split(' ').at(-1)!]:terms){
     if(deadline.aborted){limited=true;break;}
     const endpoint=new URL((type.rest_namespace||'wp/v2')+'/'+type.rest_base,api);if(officeHost(endpoint.href)!==officeHost(home.url))continue;
     // Each endpoint/term keeps its own cursor: exhausted related terms must not generate out-of-range requests.
     const cursorId='api:'+endpoint.href+'|'+term;const startPage=page===1?1:Number(previous?.next[cursorId]||0);if(!startPage)continue;
     for(let p=startPage;p<startPage+2;p++){
      const u=new URL(endpoint);u.search=new URLSearchParams({search:term,per_page:'20',page:String(p),orderby:'date',order:'desc',_fields:'id,link,date,date_gmt,title,content,excerpt'}).toString();
      const doc=await read(u.href,role==='committee'?'Committee archive API':'Office archive API');if(!doc){next[cursorId]=String(p);more=true;break;}const items=JSON.parse(doc.body);if(!Array.isArray(items))throw Error('Unsupported API response');apiSucceeded=true;apiAvailable=true;let n=0;
      for(const item of items){try{if(!item.link||officeHost(officialUrl(item.link).href)!==officeHost(home.url))continue;const date=publicationDate(item.date_gmt?item.date_gmt+'Z':item.date||'');if(!date){skipped++;continue;}
       const title=load(String(item.title?.rendered||'')).text();const text=articleBody('<article>'+String(item.content?.rendered||item.excerpt?.rendered||'')+'</article>');
       const row=attachEvidence(record(member,item.link,title,text,date,'public archive API'),member,text,role);if(/^\d{4}-\d{2}-\d{2}T/.test(item.date||''))row.publicationDay=item.date.slice(0,10);
       if(accept(row,role)){n++;apiMatches++;}
      }catch{skipped++;}}
      checks.push({url:doc.url,kind:role==='committee'?'Committee archive API':'Office archive API',status:items.length?'ok':'empty',found:n,message:`Publisher page ${p}: ${items.length} publications inspected, ${n} body-text matches. Terms: ${terms.join(', ')}.`});
      const last=doc.totalPages?p>=doc.totalPages:items.length<20;
      if(last)break;if(p===startPage+1){next[cursorId]=String(p+1);more=true;}
     }
    }}
   }catch{checks.push({url:types.url,kind:'Publication API',status:'failed',found:0,message:'API unavailable or unsupported; the public HTML search is tried independently.'});}
  }
  // An empty/failed API is not evidence that the HTML archive has no matching statements.
  if(!apiAvailable||(!apiMatches&&page===1)||(page>1&&Object.keys(previous?.next||{}).some(k=>k.startsWith(home.url+'|')))){
   let supported=false;
   for(const term of role==='committee'?[member.name.split(' ').at(-1)!]:terms){
    const cursorId=home.url+'|'+term;
    let target=page>1?previous?.next[cursorId]||null:searchForm(home.body,home.url,term);
    if(!target)continue;supported=true;
    const candidates=new Set<string>();
    for(let p=0;p<2&&target&&!deadline.aborted;p++){
     const doc=await read(target,role==='committee'?'Committee search':'Office search');if(!doc)break;
     const links=articleLinks(doc.body,doc.url);links.forEach(u=>candidates.add(u));
     checks.push({url:doc.url,kind:role==='committee'?'Committee search':'Office search',status:links.length?'ok':'empty',found:links.length,message:`Publisher search page inspected for “${term}”; article bodies and attribution are validated separately.`});
     target=nextPage(doc.body,doc.url);if(p===1&&target){next[cursorId]=target;more=true;}
    }
    const links=[...candidates].filter(u=>!results.has(u)).slice(0,36);if(candidates.size>36)limited=true;
    for(let i=0;i<links.length&&!deadline.aborted;i+=4)await Promise.all(links.slice(i,i+4).map(async u=>{const doc=await read(u,'Publication page');if(!doc)return;const row=parseArticle(member,doc.url,doc.body);const kept=row&&accept(row,role);if(!row)skipped++;
     checks.push({url:doc.url,kind:'Publication page',status:row?'ok':'empty',found:kept?1:0,message:kept?'Publication date, matching body text and attribution checked.':row?'Excluded: no relevant body text or attributable committee statement.':'Skipped: reliable date or article text unavailable.'});}));
   }
   if(!supported&&!apiSucceeded)checks.push({url:home.url,kind:'Archive search',status:'failed',found:0,message:'No supported public archive search; no guessed results were inserted.'});
  }
 }
 try{await website(member.url,'office');}catch(e){checks.push({url:member.url,kind:'Office archive',status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});}
 // A blocked office does not end the search. Committee URLs are resolved from the official chamber directory and current assignments.
 if((results.size<3||checks.some(c=>c.kind==='Office website'&&c.status==='failed'))&&!deadline.aborted){
  try{const sources=await committeeSources(member,terms);if(!sources.length)checks.push({url:member.url,kind:'Committee fallback',status:'empty',found:0,message:'No assigned committee search endpoint resolved from the official directory.'});
   await Promise.all(sources.map(u=>website(u,'committee').catch(e=>{checks.push({url:u,kind:'Committee fallback',status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});})));}
  catch{checks.push({url:member.url,kind:'Committee directory',status:'failed',found:0,message:'Committee directory unavailable. Successful office results are preserved.'});}
 }
 if(deadline.aborted)limited=true;
 const statements=[...results.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 for(const row of statements)saveRetrievedStatement(row);
 const successful=checks.some(c=>(c.status==='ok'||c.status==='empty')&&c.kind!=='Committee fallback');
 const coverage:Coverage={memberId:member.id,status:checks.some(c=>c.status==='failed')||limited?(successful?'partial':'failed'):'complete',startedAt,finishedAt:new Date().toISOString(),checks,retrieved:statements.length,skipped,cached:false,page,hasMore:more&&page<20,scope:`Office archives; up to two assigned committees ranked by subject when office retrieval is blocked or sparse. Batch ${page}, two publisher pages per term and type, up to 36 HTML articles per term, ${requests} requests, 55-second deadline. Terms: ${terms.join(', ')}. Body-text relevance and publisher attribution checked without AI. ${limited?'A retrieval limit was reached. ':''}Not exhaustive. Independent news, social platforms, video transcripts and Congressional Record are not automatically searched.`,lastSuccessfulAt:successful?new Date().toISOString():(metadata('discovery:'+member.id) as Coverage|null)?.lastSuccessfulAt||null};
 return {statements,coverage,terms,next};
}
