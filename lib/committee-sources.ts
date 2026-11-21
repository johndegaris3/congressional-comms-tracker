import {load} from 'cheerio';
import {fetchOfficial,officeHost} from './auto-fetch';
import {metadata,setMetadata} from './db';
import type {Member} from './types';
const normalize=(s:string)=>s.toLowerCase().replace(/^(?:permanent select committee on|select committee on|special committee on|committee on the|committee on|committee of|committee)\s+/,'').replace(/[^a-z0-9]/g,'');
export async function committeeSources(member:Member,terms:string[]=[]):Promise<string[]>{
 const key='committee:directory:'+member.chamber;let entries=metadata(key) as {at:string;links:{name:string;url:string}[]}|null;
 if(!entries||Date.now()-Date.parse(entries.at)>86400000){
  const source=member.chamber==='Senate'?'https://www.senate.gov/committees/index.htm':'https://www.house.gov/committees';
  const doc=await fetchOfficial(source);const $=load(doc.body);const links:{name:string;url:string}[]=[];
  $('a[href]').each((_,el)=>{try{const url=new URL($(el).attr('href')!,source);if(!/^https?:$/.test(url.protocol)||!url.hostname.endsWith(member.chamber==='Senate'?'.senate.gov':'.house.gov')||url.username||url.password||url.port)return;url.protocol='https:';const name=$(el).text().replace(/\s+/g,' ').trim();if(name.length>5)links.push({name:normalize(name),url:url.href});}catch{}});
  entries={at:new Date().toISOString(),links};setMetadata(key,entries);
 }
 const names=[...new Set((member.committees||[]).map(c=>normalize(c.name.split(' / ')[0])))];
 return [...new Set(entries.links.filter(e=>names.includes(e.name)&&officeHost(e.url)!=='www.senate.gov'&&officeHost(e.url)!=='senate.gov').sort((a,b)=>committeeScore(b.name,terms)-committeeScore(a.name,terms)||a.name.localeCompare(b.name)).map(e=>e.url))].slice(0,2);
}
export function committeeScore(name:string,terms:string[]){
 const query=terms.join(' ').toLowerCase();const topics:[RegExp,RegExp][]=[[/\b(epa|environment|oil|petroleum|crude|water|climate|energy)\b/,/environment|energy|naturalresources/],[/\b(housing|mortgage|bank|finance|credit|tariff)\b/,/banking|financialservices|finance/],[/\b(health|healthcare|medicaid|medicare|hospital|aging)\b/,/health|aging/],[/\b(science|quantum|technology)\b/,/science|commerce/],[/\b(defense|military|veterans)\b/,/armedservices|veterans/]];
 return topics.reduce((n,[q,c])=>n+(q.test(query)&&c.test(name)?10:0),0)+terms.filter(t=>normalize(name).includes(normalize(t))&&t.length>3).length;
}
