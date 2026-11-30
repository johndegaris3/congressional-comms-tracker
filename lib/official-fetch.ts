import { apiDataGovKey } from './api-data-gov';
const MAX_BYTES = 5_000_000;
export function officialUrl(value:string): URL {
 const u = new URL(value);
 if(u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || !(u.hostname === 'senate.gov' || u.hostname.endsWith('.senate.gov') || u.hostname === 'house.gov' || u.hostname.endsWith('.house.gov') || u.hostname === 'api.congress.gov' || u.hostname === 'www.congress.gov')) throw new Error('Only official congressional HTTPS sources on the standard port are supported.');
 return u;
}
export async function officialFetch(value:string): Promise<string> {
 const u = officialUrl(value);
 const headers:Record<string,string>={Accept:'application/json, application/xml, text/xml, application/rss+xml'};
 if(u.hostname==='api.congress.gov')headers['X-Api-Key']=apiDataGovKey();
 const response = await fetch(u, {signal:AbortSignal.timeout(15000), redirect:'error', cache:'no-store', headers});
 if(!response.ok) throw new Error(`Official source returned HTTP ${response.status}`);
 if(Number(response.headers.get('content-length')) > MAX_BYTES) { await response.body?.cancel(); throw new Error('Official source response too large'); }
 const reader=response.body?.getReader(); if(!reader) throw new Error('Official source returned an empty response');
 const chunks:Uint8Array[]=[]; let bytes=0;
 try { while(true) { const {done,value:chunk}=await reader.read(); if(done)break; bytes+=chunk.byteLength; if(bytes>MAX_BYTES)throw new Error('Official source response too large'); chunks.push(chunk); } }
 catch(error) { await reader.cancel(); throw error; }
 finally { reader.releaseLock(); }
 return Buffer.concat(chunks).toString('utf8');
}
