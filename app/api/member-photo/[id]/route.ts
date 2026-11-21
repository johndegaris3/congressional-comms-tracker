import {members,metadata,setMetadata} from '@/lib/db';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
export const runtime='nodejs';
const flights=new Map<string,Promise<Response>>();
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const id=(await params).id.toUpperCase();if(!/^[A-Z]\d{6}$/.test(id)||!members().some(m=>m.id===id))return new Response(null,{status:404});
 if(flights.has(id))return (await flights.get(id)!).clone();
 const run=(async()=>{const file=join(dirname(resolve(process.env.DATABASE_PATH||'./data/tracker.sqlite')),'photos',id+'.jpg');
 const headers={'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'};
 try{return new Response(await readFile(file),{headers});}catch{}
 const old=metadata('photo:v2:'+id);if(old?.status==='unavailable'&&Date.now()-Date.parse(old.checkedAt)<6*3600000)return new Response(null,{status:404,headers:{'Cache-Control':'public, max-age=3600'}});
 for(const url of [`https://www.congress.gov/img/member/${id.toLowerCase()}_200.jpg`,`https://bioguide.congress.gov/photo/${id}.jpg`]){
  try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6000)});if(!r.ok||!r.headers.get('content-type')?.startsWith('image/jpeg')){await r.body?.cancel();continue;}
   const reader=r.body?.getReader();if(!reader)continue;const chunks:Uint8Array[]=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2500000)throw Error('Image too large');chunks.push(value);}}catch(e){await reader.cancel();throw e;}finally{reader.releaseLock();}
   const bytes=Buffer.concat(chunks);if(bytes[0]!==255||bytes[1]!==216)continue;
   await mkdir(dirname(file),{recursive:true});await writeFile(file,bytes);setMetadata('photo:v2:'+id,{status:'ok',url,checkedAt:new Date().toISOString()});return new Response(bytes,{headers});
  }catch{ /* Try only the same Bioguide identity at the alternate official host. */ }
 }
 setMetadata('photo:v2:'+id,{status:'unavailable',checkedAt:new Date().toISOString()});return new Response(null,{status:404,headers:{'Cache-Control':'public, max-age=3600'}});
 })().catch(()=>new Response(null,{status:503})).finally(()=>flights.delete(id));flights.set(id,run);return (await run).clone();
}
