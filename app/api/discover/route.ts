import {extractEvidence} from '@/lib/statement-text';
import {readJsonBody} from '@/lib/request-body';
import {members} from '@/lib/db';
import {searchCommunications} from '@/lib/subject-search';
import {discoverMember,memberResults} from '@/lib/discovery';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=90;
const recent=new Map<string,number[]>();
export async function POST(req:Request){
 const origin=req.headers.get('origin');if(origin&&origin!==(process.env.PUBLIC_ORIGIN||new URL(req.url).origin))return Response.json({error:'Cross-origin collection is not allowed'},{status:403});
 try{const {memberId,refresh,query,page=1}=await readJsonBody(req);if(typeof memberId!=='string'||!/^[A-Z]\d{6}$/.test(memberId))return Response.json({error:'Select a valid congressional member'},{status:400});
 if(query!==undefined&&(typeof query!=='string'||query.trim().length>120))return Response.json({error:'Subject must be at most 120 characters'},{status:400});
 if(!Number.isInteger(page)||page<1||page>20)return Response.json({error:'Invalid archive page'},{status:400});
 if(!members().some(m=>m.id===memberId))return Response.json({error:'Member not found in the directory'},{status:404});
 const now=Date.now();const times=(recent.get(memberId)||[]).filter(t=>now-t<60_000);if(times.length>=12)return Response.json({error:'This member was requested too frequently. Retry in a minute.'},{status:429});recent.set(memberId,[...times,now]);
 if(query?.trim()){const report=await searchCommunications(memberId,query.trim(),refresh===true,page);return Response.json({...report,statements:report.statements.map(({fullText,...row})=>row)},{headers:{'Cache-Control':'no-store'}});}
 const coverage=await discoverMember(memberId,refresh===true);return Response.json({statements:memberResults(memberId,coverage).map(({fullText,...row})=>({...row,evidence:fullText?extractEvidence(members().find(m=>m.id===memberId)!,fullText).slice(0,2):row.evidence})),coverage},{headers:{'Cache-Control':'no-store'}});
 }catch(error){if(error instanceof RangeError)return Response.json({error:'Request body exceeds the allowed size'},{status:413});if(error instanceof SyntaxError)return Response.json({error:'Send a valid JSON object'},{status:400});console.error('Discovery request failed',error);return Response.json({error:'Communications could not be retrieved. Existing cached records are preserved.'},{status:503});}
}
