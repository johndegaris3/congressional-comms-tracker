import type {Member} from './types';
const normalize=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const variants=[['bill','william'],['bob','robert'],['jim','james'],['ted','edward'],['chuck','charles'],['dick','richard','rick'],['bernie','bernard'],['alex','alexander'],['joe','joseph'],['tom','thomas'],['tim','timothy'],['deb','deborah'],['dave','david'],['pat','patrick'],['andy','andrew']];
export function memberMatches(member:Pick<Member,'name'>,query:string){
 const name=normalize(member.name);const first=normalize(member.name.split(/\s+/)[0]);
 return query.split(/\s+/).filter(Boolean).every(raw=>{const token=normalize(raw);return name.includes(token)||variants.some(g=>g.includes(token)&&g.includes(first));});
}
