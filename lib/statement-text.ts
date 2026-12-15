import {load} from 'cheerio';
import type {Member,Evidence,Statement} from './types';
export const cleanText=(s:string)=>s.replace(/\s+/g,' ').trim();
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function termsFor(query:string):string[]{
 const q=cleanText(query).toLowerCase();
 const vocabulary:Record<string,string[]>={oil:['oil','petroleum','crude'],petroleum:['petroleum','oil','crude'],energy:['energy','electricity','renewable'],housing:['housing','mortgage','homeownership'],mortgage:['mortgage','housing','homeownership'],iran:['iran','iranian','tehran'],healthcare:['healthcare','health care','medicaid']};
 return vocabulary[q]||[cleanText(query)];
}
// Topic matching: the exact phrase counts, and so does a text that uses every meaningful word of
// the subject in any order and in simple plural/verb forms ("whistleblower protections" also matches
// "protections for whistleblowers"; "tariffs" also matches "tariff"). Requiring the exact phrase
// rejected clearly relevant press releases.
const STOPWORDS=new Set(['a','an','and','the','of','on','in','for','to','with','about','or','at','by','from','vs','versus']);
function wordPattern(word:string){
 const w=word.toLowerCase();
 if(w.length>4&&/ies$/.test(w))return '\\b'+escape(w.slice(0,-3))+'(?:y|ies)\\b';            // policies → policy
 if(w.length>4&&/y$/.test(w))return '\\b'+escape(w.slice(0,-1))+'(?:y|ies)\\b';              // policy → policies
 let stem=w;
 if(w.length>4&&/(?:ch|sh|x|z|ss)es$/.test(w))stem=w.slice(0,-2);                          // taxes → tax
 else if(w.length>4&&/s$/.test(w)&&!/ss$/.test(w))stem=w.slice(0,-1);                      // tariffs → tariff
 return '\\b'+escape(stem)+'(?:s|es|ed|ing)?\\b';
}
// How many times the subject is mentioned (phrase, or its first meaningful word as a proxy).
export function mentions(text:string,terms:string[]){let n=0;for(const term of terms){const words=cleanText(term).split(/\s+/).filter(w=>w.length>2&&!STOPWORDS.has(w.toLowerCase()));const pattern=words.length?wordPattern(words.sort((a,b)=>b.length-a.length)[0]):'\\b'+escape(term)+'\\b';n+=(text.match(new RegExp(pattern,'gi'))||[]).length;}return n;}
export function relevant(text:string,terms:string[]){return terms.some(term=>{
 if(new RegExp('\\b'+escape(term)+'\\b','i').test(text))return true;
 const words=cleanText(term).split(/\s+/).filter(w=>w.length>2&&!STOPWORDS.has(w.toLowerCase()));
 return words.length>0&&words.every(w=>new RegExp(wordPattern(w),'i').test(text));
});}
export function articleBody(html:string):string{
 const $=load(html);$('script,style,nav,footer,form,.related-posts,.related-content,.share-buttons').remove();
 // .js-press-release / .RawHTML / .PageContent: layout used by many Senate offices (e.g. Cruz),
 // whose releases otherwise read as blank pages.
 for(const selector of ['.bodycopy','.ArticleBody .RawHTML','.ArticleBody','.js-press-release','.PageContent .RawHTML','.PageContent','.article__content','.story-body','.story-content','.RichTextStoryBody','[data-component="text-block"]','.evo-press-release__body','.field--name-body','.elementor-widget-theme-post-content','.entry-content','[itemprop="articleBody"]','.press-release-body','.news-body','.article-body','.body-content','article','main']){
  const el=$(selector).first();if(!el.length)continue;
  const paragraphs=el.find('p,blockquote>p,li').toArray().filter(e=>!$(e).parents('nav,footer,form').length).map(e=>cleanText($(e).text())).filter(s=>s.length>15);
  if(paragraphs.join(' ').length>80)return paragraphs.join('\n\n').slice(0,80000);
 }
 // Last resort for unrecognized layouts: the page's own paragraphs, outside menus, headers and footers.
 const loose=$('body p').toArray().filter(e=>!$(e).parents('nav,header,footer,form,aside').length).map(e=>cleanText($(e).text())).filter(s=>s.length>15);
 if(loose.join(' ').length>200)return loose.join('\n\n').slice(0,80000);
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
   if(before.trim()){lead=before;
    const actor=before.replace(/^[A-Z][A-Z .,'\-]{2,65}\s*[—–]\s*/,'').replace(/^Today,?\s*/i,'');
    const at=actor.search(person);const prefix=at<0?'':actor.slice(0,at).replace(/U\.S\.|\b(?:Senator|Representative|Congressman|Congresswoman|Sen|Rep|Dr)\.?/g,'').trim();
    const namedActor=at>=0&&at<100&&(!prefix||prefix.split(/\s+/).every(t=>/^[A-Z][a-zA-Z.’'\-]*$/.test(t)));
    statementOwner=namedActor&&actor.search(person)<actor.search(/\b(released|issued|provided)\b/i)&&/\b(released|issued|provided)\b.{0,65}\bstatement\b/i.test(actor)&&!/(?:Senators|Representatives|lawmakers|colleagues)\b/i.test(actor);
   }
  }
  const regex=/[“"]([^“”"]{35,4500})(?:[”"]|$)/g;let match:RegExpExecArray|null;let paragraphOwner=false;
  while((match=regex.exec(paragraph))){
   const text=match[1];if(!text.trim()||/\[\s*…\s*\]|\[\.\.\.\]/.test(text))continue;
   const begin=match.index+1;const after=paragraph.slice(begin+text.length+1).split(/[“"]/)[0].slice(0,200);
   const before=paragraph.slice(0,match.index).slice(-400);
   // “…,” Grassley said. / “…,” Sen. Chuck Grassley (R-Iowa) wrote. — name first, then the verb: the most
   // common press-release form. Only the member's own name directly before the verb counts, so
   // “…,” Durbin and Grassley said is not treated as the member alone.
   const nameFirst=new RegExp('^[\\s,.;:—–-]*(?:U\\.S\\.\\s+)?(?:(?:Sen|Rep|Senator|Representative|Congressman|Congresswoman|Chairman|Chairwoman|Ranking Member|Leader|Speaker)\\.?\\s+)?(?:[A-Z][\\w.’\'\\-]*\\s+){0,3}'+escape(family)+'(?:,?\\s+(?:Jr|Sr)\\.?)?(?:\\s*\\([^)]{0,30}\\))?,?\\s+(?:also\\s+)?(?:said|wrote|added|stated|continued|concluded|noted|explained|emphasized|stressed|warned|argued|told|posted|tweeted|responded)\\b').test(after);
   const following=after.match(/^[\s,.;:—–-]*(said|wrote|added|stated|continued|concluded|noted|explained|told|posted|tweeted|responded)\b([\s\S]*)/i);
   const preceding=before.match(/([\s\S]{0,300})\b(said|stated|wrote|added|continued|concluded|noted|posted|tweeted|responded)(?:\s+on\s+(?:X|Twitter|Facebook|social media))?\s*[:,—–-]?\s*$/i);
   const rawAttribution=following?following[2]:preceding?preceding[1]:'';
   const sentences=rawAttribution.replace(/\b(?:U\.S\.|Sen\.|Rep\.|[A-Z]\.)/g,'').split(/[.!?;\n]/);
   const attribution=(following?sentences[0]:sentences.at(-1))||'';
   const joint=/\b(lawmakers|senators|members|delegation)\b/i.test(attribution)&&(person.test(attribution)||groupIntroduction(intro)||groupIntroduction(lead));
   const verbs='said|stated|wrote|added|continued|concluded|noted|stressed|argued|explained|warned|posted|tweeted|responded|highlighted|emphasized|recalled|described|advocated|forecasted';
   const introduced=new RegExp('\\b'+escape(family)+'\\b\\s+(?:also\\s+)?(?:'+verbs+')\\b[^“”"]{0,240}:\\s*$','i').test(before);
   const nameIndex=attribution.search(person);const namePrefix=nameIndex<0?'':attribution.slice(0,nameIndex).replace(/\b(?:U\.S\.|Senator|Representative|Congressman|Congresswoman|Sen\.?|Rep\.?|Dr\.?|the)\b/gi,'').trim();
   const namedFollowing=nameIndex>=0&&nameIndex<75&&(!namePrefix||namePrefix.split(/\s+/).every(t=>/^[A-Z][a-zA-Z.’'\-]*$/.test(t)));
   const namedPreceding=person.test(attribution)&&new RegExp('\\b'+escape(family)+'\\b(?:\\s*\\([^)]{0,30}\\))?\\s*$','i').test(attribution);
   const own:boolean=(!following&&nameFirst)||Boolean(attribution?(following?namedFollowing:namedPreceding)&&!joint:(statementOwner||introduced||paragraphOwner&&/\b(?:said|wrote|added|continued|stated|noted)\b[^“”"]{0,100}[.!:]\s*$/.test(before)&&person.test(before)));
   if(attribution||nameFirst)paragraphOwner=own;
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
 // Speaker-labelled interview transcripts: never carry a speaker through another named turn.
 let transcriptOffset=0;let transcriptOwner=false;
 for(const paragraph of paragraphs){
  const label=paragraph.match(/^(?:SEN(?:ATOR)?\.?|REP(?:RESENTATIVE)?\.?|CONGRESS(?:MAN|WOMAN))?\s*([A-Z][A-Z .’'\-]{2,55}):\s*/);
  if(label)transcriptOwner=person.test(label[1]);
  if(label&&transcriptOwner){const text=paragraph.slice(label[0].length);if(text.length>=35){const start=transcriptOffset+label[0].length;evidence.push({kind:'member_quote',text,attribution:`Speaker-labelled transcript attributed to ${member.name} by the publisher`,context:paragraph,start,end:start+text.length});}}
  transcriptOffset+=paragraph.length+2;
 }
 return evidence.filter((e,i,all)=>all.findIndex(x=>x.text.replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase()===e.text.replace(/[^\p{L}\p{N}]+/gu,' ').trim().toLowerCase())===i).slice(0,16);
}
export function attachEvidence(row:Statement,member:Member,text:string,role:'office'|'committee'='office'):Statement{
 const fullText=text.trim();const quoted=extractEvidence(member,fullText);
 return {...row,fullText,evidence:[...quoted,...authoredEvidence(row,member,fullText)].slice(0,16),sourceRole:role};
}
const host=(u:string)=>{try{return new URL(u).hostname.replace(/^www\./,'').toLowerCase();}catch{return '';}};
// Pieces the member writes in their own voice, without quotation marks: Q&A columns ("Q: … A: …")
// and op-eds/columns. Only trusted when published on the member's OWN office website, and labelled
// as such, so committee pages and news sites never get this treatment.
export function authoredEvidence(row:Statement,member:Member,fullText:string):Evidence[]{
 if(!member.url||!host(row.url)||host(row.url)!==host(member.url))return [];
 const paragraphs=fullText.split(/\n\n/);const out:Evidence[]=[];let offset=0;
 const isQA=paragraphs.filter(p=>/^Q\s*[:.]/.test(p)).length>=1&&paragraphs.some(p=>/^A\s*[:.]/.test(p));
 const isOpEd=!isQA&&(/\/(?:commentary|op-?eds?|opinion|columns?)\//i.test(row.url)||/\bop-?ed\b|\bcolumn\b/i.test(row.title||''));
 let inAnswer=false;
 for(const p of paragraphs){
  if(isQA){
   if(/^Q\s*[:.]/.test(p))inAnswer=false;
   const a=p.match(/^A\s*[:.]\s*/);if(a)inAnswer=true;
   const text=a?p.slice(a[0].length):p;const start=offset+(a?a[0].length:0);
   if(inAnswer&&text.length>=35&&text.length<=4500)out.push({kind:'member_quote',text,attribution:`Written by ${member.name}: Q&A column on the member's official website`,context:text,start,end:start+text.length});
  }else if(isOpEd&&/\b(?:I|I’ve|I've|I’m|I'm|I’ll|I'll|my|me|we|our)\b/.test(p)&&!/^[“"]/.test(p)&&p.length>=35&&p.length<=4500){
   out.push({kind:'member_quote',text:p,attribution:`Written by ${member.name}: op-ed published on the member's official website`,context:p,start:offset,end:offset+p.length});
  }
  offset+=p.length+2;
 }
 return out;
}
export function evidenceFor(row:Statement,terms:string[]=[]):Evidence[]{
 const quotes=(row.evidence||[]).filter(e=>!terms.length||relevant(e.text,terms));
 if(quotes.length)return quotes.slice(0,2);
 // The publication is about the subject but the member's quote uses other words (common: the
 // release says "Iran" and the quote says "the regime"). Still show the member's own attributed
 // words from that on-topic publication rather than discarding it. Committee results keep their
 // stricter on-topic-quote check in subject-search.ts.
 // Only when the subject is central (in the title, or mentioned at least twice), so a passing
 // mention in an unrelated release does not count.
 const text0=row.fullText||row.body;
 if(terms.length&&(relevant(row.title||'',terms)||mentions(text0,terms)>=2)){const own=(row.evidence||[]).filter(e=>e.kind!=='publisher_description');if(own.length)return own.slice(0,2);}
 const text=row.fullText||row.body;const paragraphs=text.split(/\n\n/);const selected=paragraphs.find(p=>!/[“”"]/.test(p)&&(!terms.length||relevant(p,terms)));
 if(!selected)return [];
 const raw=selected.length>1000?selected.slice(0,1000).replace(/\s+\S*$/,''):selected;
 const start=text.indexOf(raw);return [{kind:'publisher_description',text:raw,attribution:'Publisher description; no matching individually attributed quotation established',context:raw,start,end:start+raw.length}];
}
