import {members} from '@/lib/db';
import {memberPhoto} from '@/lib/member-photos';
export const runtime='nodejs';
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const id=(await params).id.toUpperCase();if(!/^[A-Z]\d{6}$/.test(id))return new Response(null,{status:404});const member=members().find(m=>m.id===id);if(!member)return new Response(null,{status:404});
 try{const photo=await memberPhoto(member);if(!photo)return new Response(null,{status:404,headers:{'Cache-Control':'public, max-age=3600'}});
  return new Response(Buffer.from(photo.bytes),{headers:{'Content-Type':photo.status.contentType||'image/jpeg','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response(null,{status:503});}
}
