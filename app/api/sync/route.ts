import {authorize,failure} from '@/lib/auth';
import {syncMembers,syncRosters,syncFeeds,syncPressApis,recordImport} from '@/lib/sync';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(req:Request){
 try{
  authorize(req);const {kind}=await req.json();let message:string;
  if(kind==='members')message=`Imported ${await syncMembers()} Congress.gov member profiles.`;
  else if(kind==='rosters')message=`Imported ${await syncRosters()} profiles from the official Senate and House rosters.`;
  else if(kind==='feeds'||kind==='press'){
   const result=kind==='press'?await syncPressApis():await syncFeeds();
   message=`Added ${result.count} communications from ${result.scanned} items; ${result.skipped} skipped. Existing source URLs are kept without duplication.`;
   if(result.errors.length)message+=' '+result.errors.join(' ');
   if(!result.scanned && result.errors.length)return Response.json({error:message},{status:502});
  }else throw new Error('Unknown sync kind');
  recordImport(kind,message);return Response.json({message});
 }catch(e){return failure(e);}
}
