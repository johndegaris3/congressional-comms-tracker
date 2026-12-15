import {officialUrl} from './official-fetch';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';
import {fetchOfficial,officeHost} from './auto-fetch';
import {members,metadata,setMetadata,saveRetrievedStatement} from './db';
import {articleLinks,newsSections,parseArticle,publicationDate,record,type Coverage,type SourceCheck} from './discovery';
import {articleBody,attachEvidence,evidenceFor,termsFor,relevant} from './statement-text';
import {validateRange,inRange,archiveDates,type DateRange} from './date-range';
import {discoverWeb,fetchEvidence,evidenceUrl,isCongressional,linkedReporting,originalPostLinks} from './web-discovery';
import {readableResults} from './statement-results';
import {committeeSources} from './committee-sources';
import {archiveCandidates,PRESS_ARCHIVE} from './congress-press';
import type {Statement,Member} from './types';
export const searchTerms=termsFor;
export const relevantText=relevant;
export function matchPosition(text:string,terms:string[]){return terms.reduce((n,t)=>{const i=text.toLowerCase().indexOf(t.toLowerCase());return i<0?n:n<0?i:Math.min(n,i);},-1);}
export function searchForm(html:string,base:string,term:string):string|null{
 const $=load(html);for(const el of $('form').toArray()){const f=$(el);if((f.attr('method')||'get').toLowerCase()!=='get')continue;const input=f.find('input[name]').toArray().find(e=>/^(s|search_api_fulltext|search|query|keys|q)$/.test($(e).attr('name')||''));if(!input)continue;
  try{const url=new URL(f.attr('action')||base,base);if(officeHost(url.href)!==officeHost(base)||url.protocol!=='https:')continue;for(const hidden of f.find('input[type=hidden][name]').toArray()){const name=$(hidden).attr('name')!;if(!/token|csrf|nonce/i.test(name))url.searchParams.append(name,$(hidden).attr('value')||'');}url.searchParams.set($(input).attr('name')!,term);return url.href;}catch{}
 }return null;
}
export function nextPage(html:string,base:string):string|null{
 const $=load(html);const links=$('a[rel="next"],.pager__item--next a,a[title="Go to next page"],a[aria-label="Next page"],.next.page-numbers').toArray();
 const generic=$('a[href]').toArray().filter(e=>/^(next(?: page)?|next\s*[›»]|›|»|older posts)\s*$/i.test($(e).text().trim()));
 for(const e of [...links,...generic])try{const u=new URL($(e).attr('href')!,base);if(u.protocol==='https:'&&officeHost(u.href)===officeHost(base)&&u.href!==base&&!u.username&&!u.password)return u.href;}catch{}return null;
}
type Report={statements:Statement[];coverage:Coverage;terms:string[];next:Record<string,string>;unavailable:import('./types').SourceFinding[]};
const flights=new Map<string,Promise<Report>>();
export async function searchCommunications(id:string,query:string,refresh=false,page=1,range:DateRange={}):Promise<Report>{
 range=validateRange(range.from,range.to);
 const member=members().find(m=>m.id===id);if(!member)throw Error('Member unavailable');
 const queryKey='subject:v21:'+id+':'+(process.env.BRAVE_SEARCH_API_KEY?'web-on:':'web-off:')+createHash('sha256').update(JSON.stringify([query.trim().toLowerCase(),range.from||'',range.to||''])).digest('hex');const key=queryKey+':'+page;
 const old=metadata(key) as Report|null;if(old&&!refresh&&Date.now()-Date.parse(old.coverage.finishedAt)<(old.coverage.status==='failed'?60000:900000))return {...old,coverage:{...old.coverage,cached:true}};
 if(flights.has(key))return flights.get(key)!;if(flights.size>=4)throw Error('Source retrieval is busy; retry shortly');
 const run=collect(member,query,queryKey,page,range).finally(()=>flights.delete(key));flights.set(key,run);const report=await run;setMetadata(key,report);setMetadata('discovery:'+id,report.coverage);return report;
}
async function collect(member:Member,query:string,queryKey:string,page:number,range:DateRange):Promise<Report>{
 const terms=termsFor(query);const startedAt=new Date().toISOString();const deadline=AbortSignal.timeout(65000);const checks:SourceCheck[]=[];const results=new Map<string,Statement>();const next:Record<string,string>={};let skipped=0,more=false,limited=false,requests=0;
 const visitedArticles=new Set<string>();const reportingLinks=new Set<string>();const unavailable=new Map<string,import('./types').SourceFinding>();
 const previous=page>1?metadata(queryKey+':'+(page-1)) as Report|null:null;
 Object.assign(next,previous?.next||{}); // Keep unvisited cursors if another source consumes this batch's deadline.
 function pending(key:string):string[]{delete next[key];try{const value=JSON.parse(previous?.next[key]||'[]');return Array.isArray(value)?value.filter((u):u is string=>typeof u==='string'):[];}catch{return [];}}
 function defer(key:string,urls:string[]){if(urls.length){next[key]=JSON.stringify([...new Set(urls)]);more=true;limited=true;}}
 let retries=0;
 async function read(url:string,kind:string){requests++;try{return await fetchOfficial(url,deadline);}catch(e){
  if(e instanceof Error&&e.name==='TimeoutError'&&!deadline.aborted&&retries<2&&Date.now()-Date.parse(startedAt)<35000){retries++;requests++;try{const doc=await fetchOfficial(url,deadline);checks.push({url,kind:'Request retry',status:'ok',found:0,message:'A transient timeout recovered on one retry.'});return doc;}catch{}}
  checks.push({url,kind,status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});return null;
 }}
 function accept(row:Statement,role:'office'|'committee'|'reporting'){
  const text=row.fullText||row.body;
  // Publisher search engines can stem housing into House. Always validate retrieved body text ourselves.
  if(!inRange(row,range)||!relevant(text,terms))return false;
  if(role==='committee'){
   const family=member.name.replace(/,/g,'').split(/\s+/).filter(t=>!/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(t)).at(-1)!;
   if(!relevant(text,[family]))return false;
   if(!(row.evidence||[]).some(e=>relevant(e.text,terms)))return false;
  }
  const evidence=evidenceFor(row,terms).filter(e=>e.kind!=='publisher_description');
  if(!evidence.length){unavailable.set(row.url,{url:row.url,title:row.title,publishedAt:row.publicationDay||row.publishedAt,reason:text?'No safely attributable matching statement established.':'Publication text unavailable; not counted as a statement.',description:evidenceFor(row,terms).find(e=>e.kind==='publisher_description')?.text});return false;}
  results.set(row.url,{...row,evidence,sourceRole:row.sourceRole==='reporting'?'reporting':role});return true;
 }
 async function website(url:string,role:'office'|'committee'){
  if(deadline.aborted){limited=true;return;}
  const home=await read(url,role==='office'?'Office website':'Committee website');if(!home)return;
  const $=load(home.body);let apiSucceeded=false,apiMatches=0,apiAvailable=false,archiveAvailable=false;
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
     const cursorId='api:'+endpoint.href+'|'+term;const startPage=page===1?1:Number(previous?.next[cursorId]||0);if(!startPage)continue;delete next[cursorId];
     for(let p=startPage;p<startPage+2;p++){
      const u=new URL(endpoint);u.search=new URLSearchParams({search:term,per_page:'20',page:String(p),orderby:'date',order:'desc',_fields:'id,link,date,date_gmt,title,content,excerpt'}).toString();archiveDates(u,range);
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
  if(role==='office'&&(!apiAvailable||!apiMatches||Object.keys(previous?.next||{}).some(k=>k.startsWith('archive:')||k==='pending-archive:'+home.url))&&!deadline.aborted){
   const pendingKey='pending-archive:'+home.url;
   const candidates=new Set<string>([...pending(pendingKey),...(page===1?articleLinks(home.body,home.url):[])]);
   for(const section of newsSections(home.body,home.url)){
    const cursorId='archive:'+section;let target=page===1?section:previous?.next[cursorId]||null;delete next[cursorId];
    for(let p=0;p<2&&target&&!deadline.aborted;p++){
     const doc=await read(target,'Office news archive');if(!doc){next[cursorId]=target;more=true;break;}archiveAvailable=true;articleLinks(doc.body,doc.url).forEach(u=>candidates.add(u));
     checks.push({url:doc.url,kind:'Office news archive',status:'ok',found:0,message:'Advertised office archive inspected; article dates, text and attribution checked separately.'});target=nextPage(doc.body,doc.url);if(p===1&&target){next[cursorId]=target;more=true;}
    }
    if(target){next[cursorId]=target;more=true;}
   }
   const linked=[...candidates].filter(u=>!results.has(u)&&!visitedArticles.has(u)).slice(0,24);if(candidates.size>24)limited=true;
   for(let i=0;i<linked.length&&!deadline.aborted;i+=4)await Promise.all(linked.slice(i,i+4).map(async u=>{visitedArticles.add(u);const doc=await read(u,'Archive publication');if(!doc)return;const row=parseArticle(member,doc.url,doc.body);const kept=row&&accept(row,role);if(row&&inRange(row,range)&&relevant(row.fullText||'',terms))linkedReporting(doc.body,doc.url).forEach(u=>reportingLinks.add(u));checks.push({url:doc.url,kind:'Archive publication',status:row?'ok':'empty',found:kept?1:0,message:kept?'Office archive supplied relevant attributable text.':'No in-range attributable matching statement established.'});}));
   defer(pendingKey,[...candidates].filter(u=>!results.has(u)&&!visitedArticles.has(u)));
  }
  // An empty/failed API is not evidence that the HTML archive has no matching statements.
  if(!apiAvailable||(!apiMatches&&page===1)||(page>1&&Object.keys(previous?.next||{}).some(k=>k.startsWith(home.url+'|')||k.startsWith('pending-search:'+home.url+'|')))){
   let supported=false;
   for(const term of role==='committee'?[member.name.split(' ').at(-1)!]:terms){
    const cursorId=home.url+'|'+term;
    let target=page>1?previous?.next[cursorId]||null:searchForm(home.body,home.url,term);
    const pendingKey='pending-search:'+cursorId;const candidates=new Set<string>(pending(pendingKey));
    if(!target&&!candidates.size)continue;supported=true;delete next[cursorId];
    for(let p=0;p<2&&target&&!deadline.aborted;p++){
     const doc=await read(target,role==='committee'?'Committee search':'Office search');if(!doc)break;
     const links=articleLinks(doc.body,doc.url);links.forEach(u=>candidates.add(u));
     checks.push({url:doc.url,kind:role==='committee'?'Committee search':'Office search',status:links.length?'ok':'empty',found:links.length,message:`Publisher search page inspected for “${term}”; article bodies and attribution are validated separately.`});
     target=nextPage(doc.body,doc.url);if(p===1&&target){next[cursorId]=target;more=true;}
    }
    if(target){next[cursorId]=target;more=true;}
    const links=[...candidates].filter(u=>!results.has(u)&&!visitedArticles.has(u)).slice(0,36);if(candidates.size>36)limited=true;
    for(let i=0;i<links.length&&!deadline.aborted;i+=4)await Promise.all(links.slice(i,i+4).map(async u=>{visitedArticles.add(u);const doc=await read(u,'Publication page');if(!doc)return;const row=parseArticle(member,doc.url,doc.body);if(row&&inRange(row,range)&&relevant(row.fullText||'',terms))linkedReporting(doc.body,doc.url).forEach(u=>reportingLinks.add(u));const kept=row&&accept(row,role);if(!row){skipped++;unavailable.set(doc.url,{url:doc.url,title:load(doc.body)('h1').first().text()||'Publication candidate',reason:'Reliable publication date or article text could not be established; not counted as a statement.'});}
     checks.push({url:doc.url,kind:'Publication page',status:row?'ok':'empty',found:kept?1:0,message:kept?'Publication date, matching body text and attribution checked.':row?'Excluded: no relevant body text or attributable committee statement.':'Skipped: reliable date or article text unavailable.'});}));
    defer(pendingKey,[...candidates].filter(u=>!results.has(u)&&!visitedArticles.has(u)));
   }
   if(!supported&&!apiSucceeded&&!archiveAvailable)checks.push({url:home.url,kind:'Archive search',status:'failed',found:0,message:'No supported public archive search; no guessed results were inserted.'});
  }
 }
 const webRun=(async()=>{
  if(!process.env.BRAVE_SEARCH_API_KEY){checks.push({url:'https://api.search.brave.com/res/v1/web/search',kind:'Broader web discovery',status:'failed',found:0,message:'Not configured: operator BRAVE_SEARCH_API_KEY required for cross-site news, interview and social-post evidence discovery. Official archives alone are incomplete.'});return;}
  if(page>1&&!previous?.next.web){const failure=previous?.coverage.checks.find(c=>c.kind==='Broader web discovery'&&c.status==='failed');if(failure)checks.push(failure);return;}
  delete next.web;
  try{const web=await discoverWeb(member,query,range,page,deadline);more=more||web.hasMore;if(web.hasMore)next['web']='true';checks.push({url:web.requestUrl,kind:'Broader web discovery',status:web.urls.length?'ok':'empty',found:web.urls.length,message:'Search index supplied candidate URLs only. Publication dates, text, relevance and attribution are independently checked; snippets are never quotations.'});
   for(let i=0;i<web.urls.length&&!deadline.aborted;i+=3)await Promise.all(web.urls.slice(i,i+3).map(u=>readEvidence(u)));
  }catch(e){checks.push({url:'https://api.search.brave.com/res/v1/web/search',kind:'Broader web discovery',status:'failed',found:0,message:e instanceof Error?e.message:'Search unavailable'});}
 })();
 async function readEvidence(url:string){
  try{evidenceUrl(url);const doc=await fetchEvidence(url,deadline);requests++;const row=parseArticle(member,doc.url,doc.body);if(!row){unavailable.set(doc.url,{url:doc.url,title:load(doc.body)('h1').first().text()||'Publication candidate',reason:'Publisher date or readable text could not be established.'});return;}
   const role=row.sourceRole==='reporting'?'reporting':isCongressional(doc.url)?(officeHost(doc.url)===officeHost(member.url)?'office':'committee'):'reporting';row.sourceRole=role;
   if(role==='reporting'){row.source=row.source==='Republished reporting (office-hosted)'?row.source:/transcript|interview/i.test(row.title)?'Interview / transcript':'News-reported quotation';row.verification='Attributed by accessed publisher';row.originalUrls=originalPostLinks(doc.body);row.provenance=`Automatically retrieved from ${doc.url}. Words reported by the accessed publisher; original social posts are not independently confirmed unless separately retrieved.`;}
   const kept=accept(row,role);checks.push({url:doc.url,kind:role==='reporting'?'Reporting evidence':'Indexed official evidence',status:'ok',found:kept?1:0,message:kept?'Publication date, relevant exact text and speaker attribution checked against accessed page.':'No in-range attributable matching statement established.'});
  }catch(e){checks.push({url,kind:'Reporting evidence',status:'failed',found:0,message:e instanceof Error?e.message:'Publication unavailable'});unavailable.set(url,{url,title:'Discovered publication',reason:'Retrieval failed; no statement text verified.'});}
 }
 // Congress Press archive first: full text of the member's office press releases, collected daily.
 // Same relevance, date and attribution rules as every other source. Live office search below still
 // runs to catch anything published since the archive's last daily update.
 if(page===1&&!deadline.aborted){
  try{const {rows,months}=await archiveCandidates(member,range,25_000);let found=0;
   for(const row of rows)if(!results.has(row.url)&&accept(row,'office'))found++;
   const pending=months.filter(m=>m.status==='pending').length,failed=months.filter(m=>m.status==='failed');
   checks.push({url:PRESS_ARCHIVE,kind:'Press release archive',status:failed.length===months.length?'failed':rows.length?'ok':'empty',found,message:`Congress Press archive: ${rows.length} of this member's releases checked across ${months.length-pending-failed.length} month(s) (${months.at(-1)?.month} to ${months[0]?.month}); ${found} matched.${pending?` ${pending} month(s) still downloading and will be included in later searches.`:''}${failed.length?` Unavailable: ${failed.map(f=>f.month).join(', ')}.`:''}`});
   if(pending)limited=true;
  }catch(e){checks.push({url:PRESS_ARCHIVE,kind:'Press release archive',status:'failed',found:0,message:e instanceof Error?e.message:'Archive unavailable'});}
 }
 try{await website(member.url,'office');}catch(e){checks.push({url:member.url,kind:'Office archive',status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});}
 // A blocked office does not end the search. Committee URLs are resolved from the official chamber directory and current assignments.
 if((results.size<3||checks.some(c=>c.kind==='Office website'&&c.status==='failed'))&&!deadline.aborted){
  try{const sources=await committeeSources(member,terms);if(!sources.length)checks.push({url:member.url,kind:'Committee fallback',status:'empty',found:0,message:'No assigned committee search endpoint resolved from the official directory.'});
   await Promise.all(sources.map(u=>website(u,'committee').catch(e=>{checks.push({url:u,kind:'Committee fallback',status:'failed',found:0,message:e instanceof Error?e.message:'Unavailable'});})));}
  catch{checks.push({url:member.url,kind:'Committee directory',status:'failed',found:0,message:'Committee directory unavailable. Successful office results are preserved.'});}
 }
 await webRun;
 const reporting=[...reportingLinks].filter(u=>!results.has(u)).slice(0,8);for(let i=0;i<reporting.length&&!deadline.aborted;i+=3)await Promise.all(reporting.slice(i,i+3).map(readEvidence));
 if(deadline.aborted)limited=true;more=more||Object.keys(next).length>0;
 const statements=[...results.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 for(const row of statements)saveRetrievedStatement(row);
 const successful=checks.some(c=>(c.status==='ok'||c.status==='empty')&&c.kind!=='Committee fallback');
 const coverage:Coverage={memberId:member.id,status:checks.some(c=>c.status==='failed')||limited||more?(successful?'partial':'failed'):'complete',startedAt,finishedAt:new Date().toISOString(),checks,retrieved:readableResults(statements,range).statements.length,skipped,cached:false,page,query,from:range.from,to:range.to,hasMore:more&&page<20,scope:`Office archives; up to two assigned committees ranked by subject when office retrieval is blocked or sparse. Batch ${page}, two publisher pages per term and type, up to 24 linked archive articles and 36 search articles per term, ${requests} requests, 65-second deadline. Terms: ${terms.join(', ')}. Body-text relevance and publisher attribution checked without AI. ${limited?'A retrieval limit was reached. ':''}Dates constrain retrieval and are rechecked against publisher dates. Broader indexed discovery requires BRAVE_SEARCH_API_KEY; supported news and interview pages are fetched as evidence, never search snippets. Linked reporting is also tried. Original social-post links are preserved but inaccessible posts are not independently confirmed. Not exhaustive; unsupported publishers, PDFs and video-only sources are excluded.`,lastSuccessfulAt:successful?new Date().toISOString():(metadata('discovery:'+member.id) as Coverage|null)?.lastSuccessfulAt||null};
 const prepared=readableResults(statements,range);return {statements:prepared.statements,unavailable:[...unavailable.values(),...prepared.unavailable],coverage,terms,next};
}
