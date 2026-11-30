// Run with: DATABASE_PATH=/path/to/tracker.sqlite node --import tsx scripts/audit-photos.mjs /tmp/audit.json
import {members,metadata} from '../lib/db.ts';
import {memberPhoto,photoMetadataKey} from '../lib/member-photos.ts';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
const ids=metadata('directory:currentIds');const roster=members().filter(m=>!ids||ids.includes(m.id));
if(!roster.length)throw Error('Load the official directory before auditing');
const results=[];const output=resolve(process.argv[2]||'/tmp/congressional-photo-audit.json');await mkdir(dirname(output),{recursive:true});
for(let i=0;i<roster.length;i+=5){await Promise.all(roster.slice(i,i+5).map(async member=>{await memberPhoto(member,process.argv.includes('--refresh'));results.push({...metadata(photoMetadataKey(member.id))});}));await writeFile(output,JSON.stringify({checkedAt:new Date().toISOString(),scope:'All current roster IDs; network, file signature, duplicate hash and official identity mapping. Not a completed independent visual identity audit.',total:roster.length,checked:results.length,results:results.sort((a,b)=>a.name.localeCompare(b.name))},null,2));console.log(`${results.length}/${roster.length} checked; ${results.filter(p=>p.status==='unavailable').length} unavailable`);}
