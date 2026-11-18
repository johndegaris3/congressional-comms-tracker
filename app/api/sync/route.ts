import {authorize,failure} from '@/lib/auth';import {syncMembers,syncFeeds} from '@/lib/sync';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(req:Request){try{authorize(req);const body=await req.json();if(body.kind==='members')return Response.json({message:`Imported ${await syncMembers()} member profiles.`});if(body.kind==='feeds'){const r=await syncFeeds();return Response.json({message:`Added ${r.count} communications. ${r.errors.join(' ')}`});}throw new Error('Unknown sync kind');}catch(e){return failure(e);}}
