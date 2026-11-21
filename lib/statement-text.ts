import {load} from 'cheerio';
import type {Member,Evidence,Statement} from './types';
export const cleanText=(s:string)=>s.replace(/\s+/g,' ').trim();
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function termsFor(query:string):string[]{
 const q=cleanText(query).toLowerCase();
 const vocabulary:Record<string,string[]>={oil:['oil','petroleum','crude'],petroleum:['petroleum','oil','crude'],energy:['energy','electricity','renewable'],housing:['housing','mortgage','homeownership'],mortgage:['mortgage','housing','homeownership'],iran:['iran','iranian','tehran'],healthcare:['healthcare','health care','medicaid']};
 return vocabulary[q]||[cleanText(query)];
}
export function relevant(text:string,terms:string[]){return terms.some(term=>new RegExp('\\b'+escape(term)+'\\b','i').test(text));}
export function articleBody(html:string):string{
 const $=load(html);$('script,style,nav,footer,form,.related-posts,.related-content,.share-buttons').remove();
 for(const selector of ['.evo-press-release__body','.field--name-body','.elementor-widget-theme-post-content','.entry-content','[itemprop="articleBody"]','.press-release-body','.news-body','.article-body','.body-content','article','main']){
  const el=$(selector).first();if(!el.length)continue;
  const paragraphs=el.find('p,blockquote>p,li').toArray().filter(e=>!$(e).parents('nav,footer,form').length).map(e=>cleanText($(e).text())).filter(s=>s.length>15);
  if(paragraphs.join(' ').length>80)return paragraphs.join('\n\n').slice(0,80000);
 }
 return '';
}
export function extractEvidence(member:Member,fullText:string):Evidence[]{
 const tokens=member.name.replace(/,/g,'').split(/\s+/).filter(t=>!/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(t));
 const family=tokens.at(-1)||member.name;const person=new RegExp('\\b'+escape(family)+'\\b','i');
 const evidence:Evidence[]=[];const paragraphs=fullText.split(/\n\n/);let offset=0;let lead='';let statementOwner=false;
 const intro=paragraphs.slice(0,3).join(' ');
 const groupIntroduction=(s:string)=>person.test(s)&&/\b(and|colleagues|lawmakers|senators|members|joint)\b/i.test(s)&&person.test(s)&&s.search(person)<s.search(/\b(led|joined|wrote|signed|pressed|introduced|urged|demand(?:ed|ing)?|called|sent|released|issued)\b/i);
 for(const paragraph of paragraphs){
  const startsQuote=/^[“"]/.test(paragraph);
  if(!startsQuote){
   const before=paragraph.split(/[“"]/)[0];
   if(before.trim()){lead=before;statementOwner=person.test(before)&&before.search(person)<before.search(/\b(released|issued|provided)\b/i)&&/\b(released|issued|provided)\b.{0,65}\bstatement\b/i.test(before)&&!/(?:Senators|Representatives|lawmakers|colleagues)\b/i.test(before);}
  }
  const regex=/[“"]([^“”"]{35,4500})(?:[”"]|$)/g;let match:RegExpExecArray|null;
  while((match=regex.exec(paragraph))){
   const text=match[1];if(!text.trim()||/\[\s*…\s*\]|\[\.\.\.\]/.test(text))continue;
   const begin=match.index+1;const after=paragraph.slice(begin+text.length+1).split(/[“"]/)[0].slice(0,200);
   const before=paragraph.slice(0,match.index).slice(-400);
   const following=after.match(/^[\s,.;:—–-]*(said|wrote|added|stated|continued|concluded|noted|explained)\b([\s\S]*)/i);
   const preceding=before.match(/([\s\S]{0,300})\b(said|stated|wrote|added|continued|concluded|noted)\s*[:,—–-]?\s*$/i);
   const rawAttribution=following?following[2]:preceding?preceding[1]:'';
   const sentences=rawAttribution.replace(/\b(?:U\.S\.|Sen\.|Rep\.|[A-Z]\.)/g,'').split(/[.!?;\n]/);
   const attribution=(following?sentences[0]:sentences.at(-1))||'';
   const joint=/\b(lawmakers|senators|members|delegation)\b/i.test(attribution)&&(person.test(attribution)||groupIntroduction(intro)||groupIntroduction(lead));
   const own=attribution?person.test(attribution)&&!joint:statementOwner;
   // An explicit different speaker always wins over the publication's member identity.
   if(!joint&&!own)continue;
   const start=offset+begin;const end=start+text.length;
   if(fullText.slice(start,end)!==text)continue;
   evidence.push({kind:joint?'joint_statement':'member_quote',text,attribution:joint?`Joint words involving ${member.name}, attributed to the named lawmakers by the publisher`:`Attributed to ${member.name} by the publisher`,context:cleanText((joint?intro+' ':lead+' ')+paragraph).slice(0,6000),start,end});
  }
  if(!startsQuote&&!paragraph.includes('“')&&!paragraph.includes('"')&&!/statement/i.test(paragraph))statementOwner=false;
  offset+=paragraph.length+2;
 }
 // Reproduced letters need not put every paragraph in quotation marks. Require both
 // a co-author introduction and an explicit full-letter-below marker before using that region.
 if(groupIntroduction(intro)&&/(?:text|version) of (?:the |their )?letter[\s\S]{0,100}below/i.test(fullText)){
  let inLetter=false;let at=0;
  for(const paragraph of paragraphs){if(/^Dear\b/i.test(paragraph)){inLetter=true;at+=paragraph.length+2;continue;}
   if(inLetter&&/^(?:Sincerely|###)/i.test(paragraph))break;
   if(inLetter&&paragraph.length>=35&&paragraph.length<=4500)evidence.push({kind:'joint_statement',text:paragraph,attribution:`Joint letter involving ${member.name}, reproduced by the publisher`,context:cleanText(intro).slice(0,2000),start:at,end:at+paragraph.length});
   at+=paragraph.length+2;
  }
 }
 return evidence.filter((e,i,all)=>all.findIndex(x=>x.text.replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase()===e.text.replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase())===i).slice(0,16);
}
export function attachEvidence(row:Statement,member:Member,text:string,role:'office'|'committee'='office'):Statement{
 const fullText=text.trim();return {...row,fullText,evidence:extractEvidence(member,fullText),sourceRole:role};
}
export function evidenceFor(row:Statement,terms:string[]=[]):Evidence[]{
 const quotes=(row.evidence||[]).filter(e=>!terms.length||relevant(e.text,terms));
 if(quotes.length)return quotes.slice(0,2);
 const text=row.fullText||row.body;const paragraphs=text.split(/\n\n/);const selected=paragraphs.find(p=>!/[“”"]/.test(p)&&(!terms.length||relevant(p,terms)));
 if(!selected)return [];
 const raw=selected.length>1000?selected.slice(0,1000).replace(/\s+\S*$/,''):selected;
 const start=text.indexOf(raw);return [{kind:'publisher_description',text:raw,attribution:'Publisher description; no matching individually attributed quotation established',context:raw,start,end:start+raw.length}];
}
