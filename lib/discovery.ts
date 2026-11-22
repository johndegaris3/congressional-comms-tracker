import {articleBody,attachEvidence} from './statement-text';
import {load} from 'cheerio';
import {XMLParser} from 'fast-xml-parser';
import {createHash} from 'node:crypto';
import {fetchOfficial,officeHost} from './auto-fetch';
import {officialUrl} from './official-fetch';
import {members,statements,saveRetrievedStatement,metadata,setMetadata} from './db';
import type {Statement,Member} from './types';
export type SourceCheck={url:string;kind:string;status:'ok'|'empty'|'failed';found:number;message:string};
export type Coverage={memberId:string;status:'complete'|'partial'|'failed';startedAt:string;finishedAt:string;checks:SourceCheck[];retrieved:number;skipped:number;cached:boolean;scope:string;hasMore?:boolean;page?:number;recordIds?:string[];query?:string;from?:string;to?:string;unreadable?:import('./types').SourceFinding[];lastSuccessfulAt?:string|null};
const clean=(v:string)=>v.replace(/\s+/g,' ').trim();
const MAX_ARTICLES=12;
export function publicationDate(value:string):{publishedAt:string;precision:'date'|'time'}|null{
 const raw=clean(value);if(!raw)return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)&&!isNaN(Date.parse(raw))&&new Date(raw).toISOString().slice(0,10)===raw)return {publishedAt:raw,precision:'date'};
 if(/(?:Z|[+-]\d{2}:?\d{2}|GMT|[A-Z]{3})$/.test(raw)&&!isNaN(Date.parse(raw)))return {publishedAt:new Date(raw).toISOString(),precision:'time'};
 const dateMatch=raw.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b/i);
 if(dateMatch){const d=new Date(dateMatch[0]+' UTC');if(!isNaN(d.getTime())&&d.getUTCDate()===Number(dateMatch[0].match(/\d{1,2}/)?.[0]))return {publishedAt:d.toISOString().slice(0,10),precision:'date'};}
 // Zone-less ISO timestamps are retained at day precision; never invent a timezone.
 const iso=raw.match(/^(\d{4}-\d{2}-\d{2})T/);return iso?publicationDate(iso[1]):null;
}
function excerpt(v:string){const text=clean(v);return text.length<=900?text:text.slice(0,900).replace(/\s+\S*$/,'')+'…';}
export function subjectFor(title:string,body:string):string{
 const value=(title+' '+body).toLowerCase();
 const themes:[string,RegExp][]=[['Health',/\b(health|medicare|medicaid|hospital|prescription|cancer)\b/],['Economy & taxes',/\b(tax|taxes|economy|economic|business|jobs|digital asset)\b/],['Infrastructure',/\b(infrastructure|bridge|transportation|water|broadband)\b/],['Defense & veterans',/\b(defense|military|veterans|army|navy)\b/],['Energy & environment',/\b(energy|climate|environment|electricity)\b/],['Education',/\b(education|schools|students)\b/]];
 return themes.find(([,rule])=>rule.test(value))?.[0]||'Other';
}
export function record(member:Member,url:string,title:string,body:string,date:{publishedAt:string;precision:'date'|'time'},method:string):Statement{
 return {id:createHash('sha256').update(member.id+'|'+url).digest('hex').slice(0,24),memberId:member.id,url,title:clean(title),body:excerpt(body)||'Publication text unavailable. Open the original source.',...date,source:/speech|remarks/i.test(url)?'Speech':/press|release/i.test(url)?'Press release':'Official publication',subject:subjectFor(title,body),verification:'Official publication',textKind:'publisher_excerpt',provenance:`Automatically retrieved from ${url} using ${method}. Publisher text with whitespace normalized; not a verified quotation spoken by the member. Subject assigned by keyword rules, not AI.`,retrievedAt:new Date().toISOString()};
}
export function parseArticle(member:Member,url:string,html:string):Statement|null{
 const $=load(html);$('script:not([type="application/ld+json"]),style,nav,footer').remove();
 const generic=/^(press releases?|newsroom|search results|media center|majority press releases|minority press releases|press release archive)$/i;const title=clean($('.newsie-titler,.ArticleHeader__title').first().text())||$('h1').toArray().map(e=>clean($(e).text())).find(t=>t.length>=8&&!generic.test(t))||'';if(title.length<8||generic.test(title))return null;
 let date=publicationDate($('meta[property="article:published_time"]').attr('content')||$('meta[name="date"]').attr('content')||$('article > header time[datetime]').first().attr('datetime')||'');
 if(!date){$('script[type="application/ld+json"]').each((_,el)=>{try{const scan=(o:any):void=>{if(!o||typeof o!=='object')return;if(o.datePublished&&!date)date=publicationDate(String(o.datePublished));for(const v of Object.values(o))if(typeof v==='object')Array.isArray(v)?v.forEach(scan):scan(v);};scan(JSON.parse($(el).text()));}catch{}});}
 if(!date){const selectors=['.evo-create-type','.date','.date-display-single','.published','.press-date','.field--name-created','article .submitted','article > header time','.PostHeader__date','.ArticleHeader__pressDate','.post-tmpl-date time'];for(const sel of selectors){date=publicationDate($(sel).first().text());if(date)break;}}
 if(!date)return null;
 const body=articleBody(html);
 const result=attachEvidence(record(member,url,title,body,date,'publication page'),member,body);result.publisher=$('meta[property="og:site_name"]').attr('content')||new URL(url).hostname;if(/^press releases?$/i.test(clean($('h1').first().text())))result.source='Press release';if(/interview|in-depth conversation/i.test(body.slice(0,1000))&&!/\/in-the-news\//i.test(new URL(url).pathname))result.source='Interview excerpts (official publication)';if(/\/in-the-news\//i.test(new URL(url).pathname)){result.sourceRole='reporting';result.source='Republished reporting (office-hosted)';result.verification='Attributed by accessed publisher';}for(const sel of ['.evo-create-type','.date','.date-display-single','.published','.press-date','.PostHeader__date','.ArticleHeader__pressDate','.post-tmpl-date time','article > header time']){const visible=publicationDate($(sel).first().text());if(visible){result.publicationDay=visible.publishedAt.slice(0,10);break;}}return result;
}
export function articleLinks(html:string,base:string):string[]{
 const $=load(html);const found=new Set<string>();
 $('a[href]').filter((_,e)=>!$(e).parents('nav,footer').length).each((_,el)=>{try{const u=officialUrl(new URL($(el).attr('href')!,base).href);u.hash='';if(officeHost(u.href)!==officeHost(base))return;
  if(/\/(press[-_]?releases?|newsroom|news|media|press|releases?|(?:majority|minority)[-_]press[-_]releases?|press-release-archive)\/?$/i.test(u.pathname))return;
  if(/(?:press[-_]?releases?|newsroom|news|media|releases?|press)\//i.test(u.pathname)&&u.pathname.split('/').filter(Boolean).length>=2&&clean($(el).text()).length>18&&!/\.(pdf|jpg|png|mp4)$/i.test(u.pathname)&&u.href!==base)found.add(u.href);
 }catch{}});return [...found];
}
export function newsSections(html:string,base:string):string[]{
 const $=load(html);const candidates:{url:string;score:number}[]=[];$('a[href]').each((_,el)=>{const text=clean($(el).text());const href=$(el).attr('href')!;if(!/press releases|newsroom|news releases|^news$|^media$/i.test(text))return;try{const u=officialUrl(new URL(href,base).href);if(officeHost(u.href)===officeHost(base))candidates.push({url:u.href,score:/press releases|news releases/i.test(text)?0:1});}catch{}});
 return [...new Set(candidates.sort((a,b)=>a.score-b.score).map(c=>c.url))].slice(0,2);
}
export function parseFeed(member:Member,body:string,base:string):Statement[]{
 const x=new XMLParser({ignoreAttributes:false,processEntities:false}).parse(body);const raw=x.rss?.channel?.item||x.feed?.entry||[];const rows=Array.isArray(raw)?raw:[raw];const records:Statement[]=[];
 for(const row of rows.slice(0,MAX_ARTICLES)){try{const links=Array.isArray(row.link)?row.link:[row.link];const href=typeof row.link==='string'?row.link:links.find((v:any)=>v&&(!v['@_rel']||v['@_rel']==='alternate'))?.['@_href'];if(!href)continue;const url=officialUrl(new URL(href,base).href);if(officeHost(url.href)!==officeHost(base))continue;
 const date=publicationDate(String(row.pubDate||row.published||''));if(!date)continue;
 const title=typeof row.title==='string'?row.title:row.title?.['#text'];if(!title)continue;const desc=row.description||row.summary?.['#text']||row.summary||row.content?.['#text']||'';const $=load(typeof desc==='string'?desc:'');records.push(record(member,url.href,load(String(title)).text(),$.text(),date,'advertised official RSS/Atom feed'));
 }catch{}}return records;
}
const flights=new Map<string,Promise<Coverage>>();
export async function discoverMember(id:string,refresh=false):Promise<Coverage>{
 const member=members().find(m=>m.id===id);if(!member)throw Error('Member not found');
 const old=metadata('recentDiscovery:v3:'+id) as Coverage|null;
 if(old&&!refresh&&Date.now()-Date.parse(old.finishedAt)<(old.status==='failed'?60_000:15*60_000))return {...old,cached:true};
 if(flights.has(id))return flights.get(id)!;
 if(flights.size>=3)throw Error('Collection capacity reached; retry shortly');
 const promise=collect(member).finally(()=>flights.delete(id));flights.set(id,promise);return promise;
}
async function collect(member:Member):Promise<Coverage>{
 const startedAt=new Date().toISOString();const deadline=AbortSignal.timeout(45000);const checks:SourceCheck[]=[];const collected=new Map<string,Statement>();let skipped=0;let requests=0;
 async function read(url:string,kind:string){requests++;try{const doc=await fetchOfficial(url,deadline);return doc;}catch(e){checks.push({url,kind,status:'failed',found:0,message:e instanceof Error?e.message:'Source unavailable'});return null;}}
 const coverage=():Coverage=>({memberId:member.id,status:collected.size?(checks.some(c=>c.status==='failed')?'partial':'complete'):'failed',startedAt,finishedAt:new Date().toISOString(),checks,retrieved:collected.size,skipped,cached:false,scope:`Official office website only; up to ${MAX_ARTICLES} recent publications, two news sections, ${requests} requests. Not an exhaustive archive. Social media, interviews, committees and Congressional Record not searched. No AI summaries generated.`});
 try{
  if(!/\.(senate|house)\.gov$/.test(new URL(member.url).hostname))throw Error('An official office URL was not available in the directory. No guessed office domain was used.');
  const home=await read(member.url,'Office website');if(!home)throw Error('Official office website could not be retrieved');
  checks.push({url:home.url,kind:'Office website',status:'ok',found:0,message:'Official office URL resolved from congressional directory.'});
  const $=load(home.body);const feedUrls=$('link[rel="alternate"]').toArray().filter(e=>/rss|atom/.test($(e).attr('type')||'')).map(e=>new URL($(e).attr('href')!,home.url).href).filter(u=>officeHost(u)===officeHost(home.url)).slice(0,2);
  const apiLink=$('link[rel="https://api.w.org/"]').attr('href');
  if(apiLink||/wp-content\//.test(home.body)){
   const apiRoot=apiLink?new URL(apiLink,home.url).href:new URL('/wp-json/',home.url).href;
   if(officeHost(apiRoot)===officeHost(home.url)){
    const typesUrl=new URL('wp/v2/types',apiRoot.endsWith('/')?apiRoot:apiRoot+'/').href;const types=await read(typesUrl,'WordPress type discovery');
    if(types){try{const entries=Object.entries(JSON.parse(types.body)).filter(([key,value]:[string,any])=>/press|release|^post$|^news$/.test(key)&&value.rest_base).sort(([a],[b])=>(/press|release/.test(a)?0:1)-(/press|release/.test(b)?0:1)).slice(0,2);
     checks.push({url:types.url,kind:'WordPress type discovery',status:entries.length?'ok':'empty',found:entries.length,message:'Discovered public publication types.'});
     for(const [key,raw] of entries){if(deadline.aborted)break;const type=raw as any;const url=new URL('wp/v2/'+type.rest_base,apiRoot.endsWith('/')?apiRoot:apiRoot+'/');url.search=new URLSearchParams({per_page:String(MAX_ARTICLES),orderby:'date',order:'desc'}).toString();const doc=await read(url.href,'Official publication API');if(!doc)continue;let n=0;const data=JSON.parse(doc.body);if(Array.isArray(data))for(const item of data){try{const link=officialUrl(String(item.link));if(officeHost(link.href)!==officeHost(home.url))continue;const date=publicationDate(item.date_gmt?item.date_gmt+'Z':item.date||'');if(!date){skipped++;continue;}const title=load(String(item.title?.rendered||'')).text();if(!title){skipped++;continue;}const body=articleBody('<article>'+String(item.content?.rendered||item.excerpt?.rendered||'')+'</article>');const row=attachEvidence(record(member,link.href,title,body,date,'discovered public '+key+' API'),member,body);if(/^\d{4}-\d{2}-\d{2}T/.test(item.date||''))row.publicationDay=item.date.slice(0,10);collected.set(link.href,row);n++;}catch{skipped++;}}
      checks.push({url:doc.url,kind:'Official publication API',status:n?'ok':'empty',found:n,message:'Publisher titles, text and original publication dates.'});if(collected.size>=MAX_ARTICLES)break;
     }
    }catch{checks.push({url:types.url,kind:'WordPress API',status:'failed',found:0,message:'Unsupported API response; trying other advertised sources.'});}}
   }
  }
  if(collected.size<MAX_ARTICLES)for(const url of feedUrls){const doc=await read(url,'RSS/Atom');if(!doc)continue;const records=parseFeed(member,doc.body,doc.url);for(const row of records){const article=await read(row.url,'Feed publication text');const complete=article?parseArticle(member,article.url,article.body):null;collected.set(row.url,complete||{...row,evidence:[],fullText:''});}checks.push({url:doc.url,kind:'RSS/Atom',status:records.length?'ok':'empty',found:records.length,message:records.length?'Publisher feed entries retrieved.':'Feed supplied no usable dated publications.'});if(collected.size>=MAX_ARTICLES)break;}
  if(collected.size<MAX_ARTICLES&&!deadline.aborted){
   const pages=[home,...(await Promise.all(newsSections(home.body,home.url).map(u=>read(u,'News index')))).filter((v):v is NonNullable<typeof v>=>Boolean(v))];
   const links=[...new Set(pages.flatMap(p=>articleLinks(p.body,p.url)))].filter(u=>!collected.has(u)).slice(0,MAX_ARTICLES-collected.size);
   for(const page of pages.slice(1))checks.push({url:page.url,kind:'News index',status:'ok',found:articleLinks(page.body,page.url).length,message:'Discovered linked publication candidates.'});
   // At most three simultaneous article reads. Never crawl the full website.
   for(let i=0;i<links.length&&!deadline.aborted;i+=3){await Promise.all(links.slice(i,i+3).map(async url=>{const doc=await read(url,'Publication page');if(!doc)return;const row=parseArticle(member,doc.url,doc.body);if(row)collected.set(row.url,row);else skipped++;checks.push({url:doc.url,kind:'Publication page',status:row?'ok':'empty',found:row?1:0,message:row?'Dated publication and publisher excerpt retrieved.':'No reliable title/publication date; record skipped.'});}));}
  }
 }catch(e){checks.push({url:member.url,kind:'Discovery',status:'failed',found:0,message:e instanceof Error?e.message:'Discovery unavailable'});}
 for(const row of [...collected.values()].slice(0,MAX_ARTICLES))saveRetrievedStatement(row);
 const report=coverage();report.lastSuccessfulAt=report.checks.some(c=>c.status==='ok'||c.status==='empty')?report.finishedAt:(metadata('discovery:'+member.id) as Coverage|null)?.lastSuccessfulAt||null;report.recordIds=[...collected.values()].slice(0,MAX_ARTICLES).map(s=>s.id);report.retrieved=Math.min(collected.size,MAX_ARTICLES);setMetadata('recentDiscovery:v3:'+member.id,report);setMetadata('discovery:'+member.id,report);return report;
}
export function memberResults(id:string,coverage?:Coverage){return statements().filter(s=>s.memberId===id&&(!coverage?.recordIds||coverage.recordIds.includes(s.id)));}
