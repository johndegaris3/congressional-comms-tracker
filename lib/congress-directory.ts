import {officialFetch} from './official-fetch';
import {metadata,setMetadata} from './db';
import type {Member} from './types';
const ROOT='https://api.congress.gov/v3/member';
const items=(v:any):any[]=>Array.isArray(v)?v:Array.isArray(v?.item)?v.item:[];
const stateCodes=new Map('AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming|AS:American Samoa|GU:Guam|MP:Northern Mariana Islands|PR:Puerto Rico|VI:Virgin Islands|VI:U.S. Virgin Islands'.split('|').map(v=>{const [code,name]=v.split(':');return [name,code];}));
export function congressMember(row:any,detail:any={}):Member {
 if(!/^[A-Z]\d{6}$/.test(row.bioguideId)||detail.bioguideId&&detail.bioguideId!==row.bioguideId)throw Error('Invalid Congress.gov member identity');
 const terms=items(detail.terms).length?items(detail.terms):items(row.terms);
 const term=terms.at(-1);const chamber=term?.chamber==='Senate'?'Senate':term?.chamber==='House of Representatives'?'House':null;
 if(!chamber)throw Error('Congress.gov member chamber missing');
 const stateName=detail.state||row.state;const state=term?.stateCode||stateCodes.get(stateName);
 if(!state)throw Error('Congress.gov member state missing');
 const district=detail.district??row.district??term?.district;
 const inverted=String(row.name||'').split(',').map((s:string)=>s.trim());
 const name=detail.directOrderName||(inverted.length===2?`${inverted[1]} ${inverted[0]}`:row.name);
 const history=items(detail.partyHistory);const party=history.at(-1)?.partyName||detail.party||row.partyName||'Unavailable';
 const url=detail.officialWebsiteUrl||detail.officialUrl;
 const office=url&&/^https?:\/\/[^/]+\.(house|senate)\.gov(?:\/|$)/i.test(url)?url.replace(/^http:/,'https:'):`https://www.congress.gov/member/${row.bioguideId}`;
 return {id:row.bioguideId,name,party:party==='Republication'?'Republican':party,chamber,state,stateName,district:chamber==='Senate'?'Statewide':term?.memberType==='Delegate'?'Delegate':term?.memberType==='Resident Commissioner'?'Resident Commissioner':district===undefined?'Unavailable':Number(district)===0?'At Large':String(district),image:detail.depiction?.imageUrl||row.depiction?.imageUrl||'',url:office,bio:'Consult the official member profile for biographical information.',updatedAt:new Date().toISOString(),provenance:`Congress.gov current-member API: ${ROOT}/${row.bioguideId}`,leadership:items(detail.leadership).filter(v=>v.current===true||String(v.current).toLowerCase()==='true').map(v=>v.type),leadershipAvailable:detail.bioguideId!==undefined};
}
export async function retrieveCongressMembers(request=officialFetch){
 const listed:any[]=[];let expected:number|undefined;
 for(let offset=0;offset<2000;offset+=250){
  const data=JSON.parse(await request(`${ROOT}?format=json&currentMember=true&limit=250&offset=${offset}`));
  if(!Array.isArray(data.members)||!Number.isInteger(data.pagination?.count))throw Error('Invalid Congress.gov member list');
  if(expected!==undefined&&expected!==data.pagination.count)throw Error('Congress.gov roster changed during pagination; retry required');
  expected=data.pagination.count;listed.push(...data.members);
  if(listed.length>=expected!)break;
  if(data.members.length===0)throw Error('Congress.gov pagination ended prematurely');
 }
 if(!expected||listed.length!==expected||new Set(listed.map(m=>m.bioguideId)).size!==expected)throw Error('Congress.gov roster incomplete or duplicated');
 const rows:Member[]=new Array(listed.length);let cursor=0;let failedDetails=0;
 await Promise.all(Array.from({length:8},async()=>{
  while(cursor<listed.length){const index=cursor++;const row=listed[index];const cache=metadata(`congress:member:${row.bioguideId}`) as {version:number;updateDate:string;detail:any}|null;let detail:any={};
   try{
    if(cache?.version===1&&cache.updateDate===row.updateDate)detail=cache.detail;
    else {const response=JSON.parse(await request(`${ROOT}/${row.bioguideId}?format=json`));detail=response.member;if(detail?.bioguideId!==row.bioguideId||detail.currentMember!==true)throw Error('Invalid current member detail');setMetadata(`congress:member:${row.bioguideId}`,{version:1,updateDate:row.updateDate,detail});}
   }catch{failedDetails++;detail=cache?.detail||{};}
   rows[index]=congressMember(row,detail);
  }
 }));
 for(const member of rows){if(member.chamber==='House'&&member.district==='Unavailable'&&rows.filter(m=>m.chamber==='House'&&m.state===member.state).length===1&&!['DC','AS','GU','MP','PR','VI'].includes(member.state))member.district='At Large';}
 if(!rows.some(m=>m.chamber==='Senate')||!rows.some(m=>m.chamber==='House'))throw Error('Congress.gov roster missing a chamber');
 return {rows,failedDetails};
}
