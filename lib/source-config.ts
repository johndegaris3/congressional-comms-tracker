import { apiDataGovConfigured } from './api-data-gov';
export const SENATE_ROSTER = 'https://www.senate.gov/general/contact_information/senators_cfm.xml';
export const HOUSE_ROSTER = 'https://clerk.house.gov/xml/lists/MemberData.xml';
export const DEFAULT_PRESS_APIS: {memberId:string; url:string; subject?:string}[] = [];

export function sourceConfiguration() {
 const warnings:string[]=[];
 function count(name:string, fallback:number) {
  const raw=process.env[name];if(!raw)return fallback;
  try{const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error('Expected array');return rows.length;}
  catch{warnings.push(`${name} is invalid. Correct its JSON array and restart; existing records remain available.`);return 0;}
 }
 const pressApiCount=count('OFFICIAL_PRESS_APIS_JSON',DEFAULT_PRESS_APIS.length);
 const rssCount=count('OFFICIAL_FEEDS_JSON',0);
 return {writesEnabled:(process.env.ADMIN_TOKEN?.length||0)>=24,congressApiConfigured:apiDataGovConfigured(),officialRostersAvailable:true,pressApiCount,rssConfigured:rssCount>0,configurationWarning:warnings.join(' ')};
}
