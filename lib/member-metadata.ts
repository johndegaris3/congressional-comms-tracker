import {load} from 'cheerio';
import {XMLParser} from 'fast-xml-parser';
import {officeHost,fetchOfficial} from './auto-fetch';
import type {Member} from './types';
export const METADATA_SOURCES=[
 'https://www.senate.gov/general/committee_assignments/assignments.htm',
 'https://www.senate.gov/senators/leadership.htm',
 'https://www.house.gov/leadership'
];
const array=(x:any):any[]=>x===undefined?[]:Array.isArray(x)?x:[x];
const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
const norm=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function houseAssignments(rows:Member[],xml:string){
 const root=new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(xml).MemberData;
 const names=new Map<string,string>();for(const c of array(root.committees?.committee)){names.set(c['@_comcode'],c['committee-fullname']);for(const sub of array(c.subcommittee))names.set(sub['@_subcomcode'],c['committee-fullname']+' / '+sub['subcommittee-fullname']);}
 return rows.map(m=>{const raw=array(root.members.member).find(r=>r['member-info']?.bioguideID===m.id);if(!raw)return m;const assignments=raw['committee-assignments']||{};return {...m,assignmentsAvailable:true,committees:[...array(assignments.committee),...array(assignments.subcommittee)].flatMap(c=>{const name=names.get(c['@_comcode']||c['@_subcomcode']);return name?[{name,role:c['@_leadership']||undefined}]:[]})};});
}
export function senateAssignments(rows:Member[],html:string){
 const $=load(html);let matched=0;const result=rows.map(m=>{if(m.chamber!=='Senate')return m;const anchor=$('a[name]').toArray().find(e=>{const link=$(e).parent().find('a[href]').last().attr('href');return link&&officeHost(link)===officeHost(m.url);});if(!anchor)return m;matched++;const section=$(anchor).parent().next('div');const committees=section.find('li').toArray().map(e=>{const own=$(e).clone();own.children('ul').remove();const raw=clean(own.text());const suffix=/\s*\((Vice\s+Chair(?:man|woman)?|Chair(?:man|woman)?|Ranking(?:\s+Member)?|Co[- ]?Chair(?:man|woman)?)\)\s*$/i;const role=raw.match(suffix)?.[1];return {name:raw.replace(suffix,''),role};}).filter(c=>c.name);return {...m,assignmentsAvailable:true,committees};});if(!matched)throw Error('Senate assignments markup unsupported');return result;
}
export function attachLeadership(rows:Member[],html:string,chamber:string){
 const $=load(html);const roles=new Map<string,string[]>();
 if(chamber==='Senate'){
  $('main a[href*=".senate.gov"]').each((_,e)=>{let node=$(e).parent();const role=clean(node.find('strong').text());if(!role||/^Chair$/i.test(role))return;const href=$(e).attr('href')!;const member=rows.find(m=>m.chamber===chamber&&officeHost(m.url)===officeHost(href));if(member)roles.set(member.id,[...(roles.get(member.id)||[]),role]);});
 }else{
  $('.leadership').each((_,e)=>{const blocks=$(e).find('h3').length?[$(e)]:$(e).find('p').toArray().map(p=>$(p));for(const b of blocks){const text=clean(b.text());const name=text.match(/Rep\.\s+([^\n]+?)(?=Represents|Assists|Heads|Elected|$)/)?.[1]?.trim();const role=clean(b.find('h2,a').first().text());if(!name||!role)continue;const tokens=name.split(/\s+/).map(norm).filter(Boolean);const candidates=rows.filter(m=>m.chamber===chamber&&tokens.every(t=>norm(m.name).includes(t)));if(candidates.length===1)roles.set(candidates[0].id,[role]);}}
 );}
 if(!roles.size)throw Error('Leadership markup unsupported');return rows.map(m=>m.chamber===chamber?{...m,leadershipAvailable:true,leadership:roles.get(m.id)||[]}:m);
}
export async function enrichMembers(rows:Member[],houseXml?:string){
 let result=houseXml?houseAssignments(rows,houseXml):rows;const reports=[];
 const docs=await Promise.allSettled(METADATA_SOURCES.map(u=>fetchOfficial(u)));
 for(let i=0;i<docs.length;i++){const doc=docs[i];try{if(doc.status==='rejected')throw doc.reason;result=i===0?senateAssignments(result,doc.value.body):attachLeadership(result,doc.value.body,i===1?'Senate':'House');reports.push({url:METADATA_SOURCES[i],status:'ok',checkedAt:new Date().toISOString(),message:'Official membership and published leadership roles parsed.'});}catch(e){reports.push({url:METADATA_SOURCES[i],status:'failed',checkedAt:null,message:e instanceof Error?e.message:'Unavailable'});}}
 return {rows:result,reports};
}
