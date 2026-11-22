import { discoveryReports,metadata,members } from '@/lib/db';
import { ensureDirectory } from '@/lib/directory';
import {photoStatuses} from '@/lib/member-photos';
import { sourceConfiguration } from '@/lib/source-config';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
 try {
  const directoryStatus=await ensureDirectory();
  const data={members:members(),statements:[]};const ids=metadata('directory:currentIds') as string[]|null;return Response.json({...data,members:ids?data.members.filter(m=>ids.includes(m.id)):data.members,retrievalReports:discoveryReports(),webSearchConfigured:Boolean(process.env.BRAVE_SEARCH_API_KEY),photoAudit:{checked:photoStatuses().length,available:photoStatuses().filter(p=>p.status==='available').length,unavailable:photoStatuses().filter(p=>p.status==='unavailable').map(p=>({id:p.id,name:p.name,reference:p.reference,attempts:p.attempts})),scope:'Official identity mapping and image availability, not an independent visual identity audit.'},metadataSources:metadata('directory:enrichment')||[], directoryStatus, connections: sourceConfiguration()}, {headers: {'Cache-Control':'no-store'}});
 } catch (error) {
  console.error('Congressional records unavailable:', error);
  return Response.json({error:'The local database could not be opened. Check the server log, Node.js 24+, and that DATABASE_PATH points to a writable persistent directory. Your records have not been replaced.', code:'DATABASE_UNAVAILABLE'}, {status:503, headers:{'Cache-Control':'no-store'}});
 }
}
