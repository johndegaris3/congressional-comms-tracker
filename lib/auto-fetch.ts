import { officialUrl } from './official-fetch';
export const officeHost = (url:string) => new URL(url).hostname.replace(/^www\./,'');
export async function fetchOfficial(url:string, signal?:AbortSignal):Promise<{url:string;body:string;totalPages?:number}> {
 let target=officialUrl(url);const startHost=officeHost(url);
 for(let hop=0;hop<4;hop++){
  const response=await fetch(target,{redirect:'manual',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000),headers:{Accept:'text/html, application/json, application/xml, text/xml, application/rss+xml, */*;q=0.5','User-Agent':'CapitolCommunicationsTracker/2.0 (public congressional research)'}});
  if(response.status>=300&&response.status<400){await response.body?.cancel();const location=response.headers.get('location');if(!location)throw Error('Redirect has no destination');target=officialUrl(new URL(location,target).href);if(officeHost(target.href)!==startHost)throw Error('Redirect to another office/domain was rejected');continue;}
  if(!response.ok){await response.body?.cancel();throw Error(`HTTP ${response.status}`);}
  const reader=response.body?.getReader();if(!reader)throw Error('Empty response');const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>3_000_000)throw Error('Response exceeded 3 MB');chunks.push(value);}}
  catch(error){await reader.cancel();throw error;}finally{reader.releaseLock();}
  return {url:target.href,body:Buffer.concat(chunks).toString('utf8'),totalPages:Number(response.headers.get('x-wp-totalpages'))||undefined};
 }throw Error('Too many redirects');
}
