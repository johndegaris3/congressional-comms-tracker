import {load} from 'cheerio';
import type {Member} from './types';
import type {DateRange} from './date-range';
// A small explicit publisher set prevents search results from becoming an arbitrary-URL proxy.
export const NEWS_HOSTS=['apnews.com','reuters.com','cbsnews.com','abcnews.com','nbcnews.com','pbs.org','npr.org','politico.com','thehill.com','bbc.com','bbc.co.uk','theguardian.com','cnn.com','washingtonpost.com','nytimes.com','foxnews.com','foxbusiness.com','c-span.org','rollcall.com','ctpublic.org'];
export function evidenceUrl(value:string):URL{
 const u=new URL(value);const host=u.hostname.replace(/^www\./,'');
 if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!(/(?:^|\.)(?:senate|house|congress|govinfo)\.gov$/.test(host)||NEWS_HOSTS.some(h=>host===h||host.endsWith('.'+h))))throw Error('This evidence publisher is outside the supported source set');
 u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/.test(k))u.searchParams.delete(k);return u;
}
export const isCongressional=(url:string)=>/(?:^|\.)(?:senate|house)\.gov$/.test(new URL(url).hostname);
export async function fetchEvidence(value:string,signal?:AbortSignal):Promise<{url:string;body:string}>{
 let target=evidenceUrl(value);const initial=target.hostname.replace(/^www\./,'');
 for(let hop=0;hop<4;hop++){
  const r=await fetch(target,{redirect:'manual',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000),headers:{Accept:'text/html,application/xhtml+xml','User-Agent':'CapitolCommunicationsTracker/3.0 (public source research)'}});
  if(r.status>=300&&r.status<400){await r.body?.cancel();const next=evidenceUrl(new URL(r.headers.get('location')||'',target).href);if(next.hostname.replace(/^www\./,'')!==initial)throw Error('Publisher redirected to another source; not followed');target=next;continue;}
  if(!r.ok){await r.body?.cancel();throw Error('HTTP '+r.status);}
  if(!/text\/html|application\/xhtml/.test(r.headers.get('content-type')||'')){await r.body?.cancel();throw Error('Source is not a readable HTML publication (PDF/video extraction is not enabled)');}
  const reader=r.body?.getReader();if(!reader)throw Error('Empty publication response');let bytes=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>3000000)throw Error('Publication exceeds retrieval limit');chunks.push(value);}}catch(e){await reader.cancel();throw e;}finally{reader.releaseLock();}
  const body=Buffer.concat(chunks).toString('utf8');if(/<title>\s*(Just a moment|Access denied|Robot Check)/i.test(body))throw Error('Source requires an access challenge; not bypassed');return {url:target.href,body};
 }throw Error('Too many publisher redirects');
}
export type WebCandidates={urls:string[];hasMore:boolean;requestUrl:string};
export function memberSearchName(member:Member){return member.name.replace(/\b[A-Z]\.\s*/g,'').replace(/,?\s*(?:Jr\.?|Sr\.?|II|III|IV)$/,'').trim();}
export function webQuery(member:Member,query:string){return '"'+memberSearchName(member).replace(/["\\]/g,'')+'" '+query.replace(/["\\]/g,' ').trim();}
export async function discoverWeb(member:Member,query:string,range:DateRange,page:number,signal:AbortSignal):Promise<WebCandidates>{
 const key=process.env.BRAVE_SEARCH_API_KEY;if(!key)throw Error('Broader web discovery is not configured. Set the server-side BRAVE_SEARCH_API_KEY. Office and committee results alone are incomplete coverage.');
 if(page>10)return {urls:[],hasMore:false,requestUrl:'https://api.search.brave.com/res/v1/web/search'};
 const u=new URL('https://api.search.brave.com/res/v1/web/search');u.search=new URLSearchParams({q:webQuery(member,query),count:'20',offset:String(page-1),search_lang:'en',country:'us',text_decorations:'false'}).toString();
 if(range.from||range.to)u.searchParams.set('freshness',(range.from||'2000-01-01')+'to'+(range.to||new Date().toISOString().slice(0,10)));
 const r=await fetch(u,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),cache:'no-store',redirect:'error',headers:{Accept:'application/json','X-Subscription-Token':key}});
 if(!r.ok){await r.body?.cancel();throw Error('Search provider returned HTTP '+r.status+(r.status===401||r.status===403?' (check operator credentials)':''));}
 if(Number(r.headers.get('content-length'))>2000000){await r.body?.cancel();throw Error('Search provider response too large');}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty search provider response');const chunks:Uint8Array[]=[];let bytes=0;try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2000000)throw Error('Search provider response too large');chunks.push(value);}}catch(e){await reader.cancel();throw e;}finally{reader.releaseLock();}
 const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!data||!Array.isArray(data.web?.results))throw Error('Search provider returned an unsupported result set');
 const urls:string[]=[];for(const item of data.web.results){try{urls.push(evidenceUrl(item.url).href);}catch{/* Unsupported publishers remain outside this release's trust boundary. */}}
 return {urls:[...new Set(urls)],hasMore:page<10&&data.query?.more_results_available===true,requestUrl:u.href};
}
export function linkedReporting(html:string,base:string):string[]{
 const $=load(html);const urls=new Set<string>();const content=$('.ArticleBody,.entry-content,.elementor-widget-theme-post-content,[itemprop="articleBody"],article').first();
 content.find('a[href]').each((_,e)=>{try{const u=evidenceUrl(new URL($(e).attr('href')!,base).href);if(!isCongressional(u.href)&&NEWS_HOSTS.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))urls.add(u.href);}catch{}});return [...urls].slice(0,8);
}
export function originalPostLinks(html:string):string[]{const $=load(html);const links=new Set<string>();$('article a[href],.ArticleBody a[href],.entry-content a[href],blockquote.twitter-tweet a[href]').each((_,e)=>{try{const u=new URL($(e).attr('href')!);if(u.protocol==='https:'&&/^(?:www\.)?(?:x\.com|twitter\.com|facebook\.com|instagram\.com)$/.test(u.hostname)&&/\/status\/[0-9]+|\/posts\/|\/p\//.test(u.pathname))links.add(u.href);}catch{}});return [...links].slice(0,5);}
