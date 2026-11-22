import type {Statement,SourceFinding} from './types';
import {inRange,type DateRange} from './date-range';
const fingerprint=(s:string)=>s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase();
export function readableResults(rows:Statement[],range:DateRange={}){
 const readable:Statement[]=[];const unavailable:SourceFinding[]=[];const seen=new Map<string,Statement>();
 // Prefer direct office/committee evidence over repeated news coverage of identical words.
 for(const row of [...rows].filter(s=>inRange(s,range)).sort((a,b)=>(a.sourceRole==='reporting'?1:0)-(b.sourceRole==='reporting'?1:0)||b.publishedAt.localeCompare(a.publishedAt))){
  const evidence=(row.evidence||[]).filter(e=>e.kind!=='publisher_description'&&e.text.length>=35&&(!row.fullText||row.fullText.slice(e.start,e.end)===e.text));
  if(!evidence.length){unavailable.push({url:row.url,title:row.title,publishedAt:row.publicationDay||row.publishedAt,reason:row.fullText?'Readable publication; no safely attributable matching statement established.':'Article text could not be retrieved or extracted. It is not counted as a statement.',description:row.evidence?.find(e=>e.kind==='publisher_description')?.text});continue;}
  const keys=evidence.map(e=>row.memberId+'|'+e.kind+'|'+fingerprint(e.text));const duplicates=keys.map(k=>seen.get(k));
  if(duplicates.every(Boolean)){
   for(const existing of new Set(duplicates as Statement[])){existing.additionalSources??=[];if(!existing.additionalSources.some(s=>s.url===row.url)&&existing.url!==row.url)existing.additionalSources.push({url:row.url,publisher:row.publisher||new URL(row.url).hostname,publishedAt:row.publicationDay||row.publishedAt});}continue;
  }
  const kept={...row,evidence:evidence.filter((_,i)=>!duplicates[i])};readable.push(kept);keys.forEach((key,i)=>{if(!duplicates[i])seen.set(key,kept);});
 }
 return {statements:readable.sort((a,b)=>(b.publicationDay||b.publishedAt.slice(0,10)).localeCompare(a.publicationDay||a.publishedAt.slice(0,10))||b.publishedAt.localeCompare(a.publishedAt)),unavailable};
}
