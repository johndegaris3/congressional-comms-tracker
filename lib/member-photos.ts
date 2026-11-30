import {members,metadata,setMetadata} from './db';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import {fetchOfficial,officeHost} from './auto-fetch';
import type {Member} from './types';
export type PhotoStatus={id:string;name:string;status:'available'|'unavailable';url?:string;reference:string;checkedAt:string;hash?:string;contentType?:string;identityBasis:string;attempts:{url:string;outcome:string}[]};
export const photoMetadataKey=(id:string)=>'photo:v4:'+id;
const key=photoMetadataKey;
const flights=new Map<string,Promise<{bytes:Uint8Array;status:PhotoStatus}|null>>();
const normalize=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function namesMember(value:string,member:Member){const tokens=normalize(member.name).split(' ').filter(t=>t.length>1&&!/^(jr|sr|ii|iii|iv)$/.test(t));const text=' '+normalize(value)+' ';return Boolean(tokens.length>1&&text.includes(' '+tokens[0]+' ')&&text.includes(' '+tokens.at(-1)+' '));}
export function officePortraits(html:string,base:string,member:Member):string[]{
 const $=load(html);const result=new Set<string>();
 $('img').each((_,e)=>{const biographyPortrait=/about|biograph|meet/i.test(new URL(base).pathname)&&namesMember($('h1,h2,title').text(),member)&&/portrait|headshot|official.photo/i.test($(e).attr('src')||'');const label=[$(e).attr('alt'),$(e).attr('title'),$(e).attr('src')?.split('/').at(-1)].filter(Boolean).join(' ');if((!namesMember(label,member)&&!biographyPortrait)||/logo|seal|flag|group|with |meeting|speaks|speaking/i.test(label))return;
  try{const u=new URL($(e).attr('src')||$(e).attr('data-src')||'',base);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&officeHost(u.href)===officeHost(base))result.add(u.href);}catch{}});
 return [...result].slice(0,3);
}
async function image(url:string){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(9000),headers:{Accept:'image/jpeg,image/png,image/webp','User-Agent':'CapitolCommunicationsTracker/3.0'}});
 if(!r.ok){await r.body?.cancel();throw Error('HTTP '+r.status);}const type=r.headers.get('content-type')?.split(';')[0]||'';
 if(!['image/jpeg','image/png','image/webp'].includes(type)){await r.body?.cancel();throw Error('Not a supported image');}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty image');const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8000000)throw Error('Image exceeds 8 MB');chunks.push(value);}}catch(e){await reader.cancel();throw e;}finally{reader.releaseLock();}
 const bytes=Buffer.concat(chunks);if(bytes.length<500||!(bytes[0]===255&&bytes[1]===216||bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'))throw Error('Invalid image signature');return {bytes,type};
}
export function photoStatuses(){const current=metadata('directory:currentIds') as string[]|null;return members().filter(m=>!current||current.includes(m.id)).map(m=>metadata(key(m.id)) as PhotoStatus|null).filter((s):s is PhotoStatus=>Boolean(s));}
export async function memberPhoto(member:Member,refresh=false){
 if(flights.has(member.id))return flights.get(member.id)!;
 const run=(async()=>{
  const old=metadata(key(member.id)) as PhotoStatus|null;const file=join(dirname(resolve(process.env.DATABASE_PATH||'./data/tracker.sqlite')),'photos-v3',member.id+'.img');
  if(old&&!refresh&&Date.now()-Date.parse(old.checkedAt)<(old.status==='available'?7*86400000:6*3600000)){if(old.status==='unavailable')return null;try{return {bytes:new Uint8Array(await readFile(file)),status:old};}catch{}}
  const status:PhotoStatus={id:member.id,name:member.name,status:'unavailable',reference:`https://bioguide.congress.gov/search/bio/${member.id}`,checkedAt:new Date().toISOString(),identityBasis:'No portrait established',attempts:[]};
  async function tryImage(url:string,basis:string){try{const {bytes,type}=await image(url);const hash=createHash('sha256').update(bytes).digest('hex');
   const other=photoStatuses().find(p=>p.id!==member.id&&p.hash===hash);if(other){status.attempts.push({url,outcome:'Rejected: same image bytes as a different current member ('+other.name+')'});return null;}
   await mkdir(dirname(file),{recursive:true});await writeFile(file,bytes);Object.assign(status,{status:'available',url,hash,contentType:type,identityBasis:basis});status.attempts.push({url,outcome:'Image fetched and signature checked'});setMetadata(key(member.id),status);return {bytes:new Uint8Array(bytes),status};
  }catch(e){status.attempts.push({url,outcome:e instanceof Error?e.message:'Image unavailable'});return null;}}
  if(member.image&&/^https:\/\/www\.congress\.gov\/img\/member\/[^/?#]+\.(?:jpg|jpeg|png)$/i.test(member.image)){const result=await tryImage(member.image,'Official Congress.gov API depiction mapped to this member’s Bioguide ID.');if(result)return result;}
  if(member.chamber==='House')try{const page=await fetchOfficial('https://clerk.house.gov/members/'+member.id);for(const url of officePortraits(page.body,page.url,member)){const result=await tryImage(url,'Named portrait on the official House Clerk profile for the same current Bioguide ID. This is source identity mapping, not independent facial identification.');if(result){status.reference=page.url;setMetadata(key(member.id),status);return result;}}}catch(e){status.attempts.push({url:'https://clerk.house.gov/members/'+member.id,outcome:e instanceof Error?e.message:'Clerk profile unavailable'});}
  for(const url of [`https://www.congress.gov/img/member/${member.id.toLowerCase()}_200.jpg`,`https://bioguide.congress.gov/photo/${member.id}.jpg`]){const result=await tryImage(url,'Official portrait URL keyed to the current roster Bioguide identity. This is source identity mapping, not independent facial identification.');if(result)return result;}
  // Only inspect advertised biography pages and explicitly named same-office images. Never guess a portrait URL or use an unlabelled social preview.
  try{const home=await fetchOfficial(member.url);const $=load(home.body);const pages=[home];const biography=$('a[href]').toArray().find(e=>/^(?:about(?: me| the senator| the congresswoman| the congressman)?|biography|bio|meet .+)$/i.test($(e).text().trim())&&(()=>{try{return officeHost(new URL($(e).attr('href')!,home.url).href)===officeHost(home.url);}catch{return false;}})());
   if(biography){const url=new URL($(biography).attr('href')!,home.url).href;if(url!==home.url)try{pages.push(await fetchOfficial(url));}catch(e){status.attempts.push({url,outcome:String(e)});}}
   for(const page of pages)for(const url of officePortraits(page.body,page.url,member)){const result=await tryImage(url,'Image explicitly named for '+member.name+' on their roster-linked official office website. Independent facial identification remains unverified.');if(result)return result;}
   status.attempts.push({url:home.url,outcome:'No usable explicitly named office portrait found'});
  }catch(e){status.attempts.push({url:member.url,outcome:e instanceof Error?e.message:'Official office unavailable'});}
  setMetadata(key(member.id),status);return null;
 })().finally(()=>flights.delete(member.id));flights.set(member.id,run);return run;
}
