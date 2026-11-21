import { discoveryReports,metadata,members } from '@/lib/db';
import { ensureDirectory } from '@/lib/directory';
import { sourceConfiguration } from '@/lib/source-config';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
 try {
  const directoryStatus=await ensureDirectory();
  const data={members:members(),statements:[]};const ids=metadata('directory:currentIds') as string[]|null;return Response.json({...data,members:ids?data.members.filter(m=>ids.includes(m.id)):data.members,retrievalReports:discoveryReports(),metadataSources:metadata('directory:enrichment')||[], directoryStatus, connections: sourceConfiguration()}, {headers: {'Cache-Control':'no-store'}});
 } catch (error) {
  console.error('Congressional records unavailable:', error);
  return Response.json({error:'The local database could not be opened. Check the server log, Node.js 24+, and that DATABASE_PATH points to a writable persistent directory. Your records have not been replaced.', code:'DATABASE_UNAVAILABLE'}, {status:503, headers:{'Cache-Control':'no-store'}});
 }
}
