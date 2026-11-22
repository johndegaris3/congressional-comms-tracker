import type {Statement} from './types';
export type DateRange={from?:string;to?:string};
export function validDay(v:unknown):v is string{return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
export function validateRange(from:unknown,to:unknown):DateRange{
 for(const v of [from,to])if(v!==undefined&&v!==''&&!validDay(v))throw new RangeError('Use valid publication dates in YYYY-MM-DD format');
 const range={from:from||undefined,to:to||undefined} as DateRange;if(range.from&&range.to&&range.from>range.to)throw new RangeError('Start date must be on or before the end date');return range;
}
export const publicationDay=(row:Pick<Statement,'publishedAt'|'publicationDay'>)=>row.publicationDay||row.publishedAt.slice(0,10);
export const inRange=(row:Pick<Statement,'publishedAt'|'publicationDay'>,range:DateRange)=>{const day=publicationDay(row);return (!range.from||day>=range.from)&&(!range.to||day<=range.to);};
export function archiveDates(url:URL,range:DateRange){
 // WordPress date comparisons can be exclusive. Fetch an extra boundary second,
 // then apply the inclusive publisher calendar-day check to every retrieved row.
 if(range.from)url.searchParams.set('after',new Date(Date.parse(range.from+'T00:00:00Z')-1000).toISOString().slice(0,19));
 if(range.to)url.searchParams.set('before',new Date(Date.parse(range.to+'T00:00:00Z')+86400000).toISOString().slice(0,19));return url;
}
