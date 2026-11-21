import {searchCommunications} from '@/lib/subject-search';
import {discoverMember,memberResults} from '@/lib/discovery';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
const recent=new Map<string,number[]>();
export async function POST(req:Request){
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return Response.json({error:'Cross-origin collection is not allowed'},{status:403});
 try{const {memberId,refresh,query}=await req.json();if(typeof memberId!=='string'||!/^[A-Z]\d{6}$/.test(memberId))return Response.json({error:'Select a valid congressional member'},{status:400});
 if(query!==undefined&&(typeof query!=='string'||query.trim().length>120))return Response.json({error:'Subject must be at most 120 characters'},{status:400});
 const now=Date.now();const times=(recent.get(memberId)||[]).filter(t=>now-t<60_000);if(times.length>=5)return Response.json({error:'This member was requested too frequently. Retry in a minute.'},{status:429});recent.set(memberId,[...times,now]);
 if(query?.trim())return Response.json(await searchCommunications(memberId,query.trim(),refresh===true),{headers:{'Cache-Control':'no-store'}});
 const coverage=await discoverMember(memberId,refresh===true);return Response.json({statements:memberResults(memberId,coverage),coverage},{headers:{'Cache-Control':'no-store'}});
 }catch(error){console.error('Discovery request failed',error);return Response.json({error:'Communications could not be retrieved. Existing cached records are preserved.'},{status:503});}
}
