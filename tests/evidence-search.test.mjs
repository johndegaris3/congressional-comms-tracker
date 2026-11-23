// Synthetic parser/network fixtures only. Never loaded by the running application.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extractEvidence,articleBody} from '../lib/statement-text.ts';
import {parseArticle} from '../lib/discovery.ts';
import {readableResults} from '../lib/statement-results.ts';
import {validateRange,inRange,archiveDates} from '../lib/date-range.ts';
import {evidenceUrl,discoverWeb,originalPostLinks} from '../lib/web-discovery.ts';
import {officePortraits} from '../lib/member-photos.ts';
const member={id:'T000002',name:'Test Example',party:'Test',state:'TS',chamber:'Senate',district:'Statewide',bio:'Synthetic fixture',image:'',url:'https://fixture.senate.gov',updatedAt:'2026-11-21'};
test('publication boundaries are inclusive, valid, and are sent to publisher archives',()=>{
 const range=validateRange('2026-10-21','2026-11-21');assert.equal(inRange({publishedAt:'2026-11-22T01:00:00Z',publicationDay:'2026-11-21'},range),true);assert.equal(inRange({publishedAt:'2026-10-20'},range),false);assert.equal(inRange({publishedAt:'2026-11-22'},range),false);assert.throws(()=>validateRange('2026-02-30','2026-11-21'));assert.throws(()=>validateRange('2026-11-22','2026-11-21'));
 const u=archiveDates(new URL('https://fixture.senate.gov/wp-json/wp/v2/posts'),range);assert.equal(u.searchParams.get('after'),'2026-10-20T23:59:59');assert.equal(u.searchParams.get('before'),'2026-11-22T00:00:00');
});
test('publications using ArticleBody RawHTML yield the full member statement and exclude the doctor',()=>{
 const html='<meta name="date" content="2026-11-06"><h1>Statement on discharge from hospital</h1><div class="ArticleBody"><div class="RawHTML"><p>Senator Test Example released the following statement upon discharge:</p><p>“Thank you for the support my family received during this difficult time.”</p><p>“I will continue working remotely while recovering and supporting constituents.”</p><p>Statement from Dr. Other Person at the hospital:</p><p>“Senator Example is expected to recover following rehabilitation and treatment.”</p></div></div>';
 const row=parseArticle(member,member.url+'/newsroom/press-releases/discharge',html);assert.equal(row.publishedAt,'2026-11-06');assert.equal(row.evidence.length,2);assert.ok(!row.evidence.some(e=>e.text.includes('expected to recover')));assert.ok(articleBody(html).includes('Dr. Other'));
});
test('quote continuations preserve the same speaker and explicit speaker changes reset ownership',()=>{
 const body='“The costs of this policy are unacceptable for our constituents,” said Senator Test Example. “The war in Iran needs congressional authorization and transparent oversight.”\n\n“The costs are justified and we should continue this operation,” said Senator Different.';
 const evidence=extractEvidence(member,body);assert.equal(evidence.length,2);assert.ok(evidence[1].text.includes('Iran'));evidence.forEach(e=>assert.equal(body.slice(e.start,e.end),e.text));
 assert.equal(extractEvidence(member,'Test Example criticized Secretary Different who said: “These words belong to the Secretary, not the Senator in this sentence.”').length,0);
});
test('speaker-labelled transcripts and member-introduced quotations exclude interviewer turns',()=>{
 const body='MARGARET INTERVIEWER: Why should the war in Iran continue without a vote in Congress?\n\nSEN. TEST EXAMPLE: The war in Iran requires congressional authorization and the public deserves answers.\n\nExample stressed that oversight is necessary: “We need the documents before voting to spend more money in Iran.”\n\nDIFFERENT PERSON: Congress should leave this entire decision to the president.';
 const e=extractEvidence(member,body);assert.equal(e.length,2);assert.ok(!e.some(x=>x.text.includes('Why should')));e.forEach(x=>assert.equal(body.slice(x.start,x.end),x.text));
});
test('article-specific headline and publication metadata are not overridden by related-story dates',()=>{
 const row=parseArticle(member,member.url+'/news/documentsingle.aspx?DocumentID=1','<meta property="article:published_time" content="2026-11-09"><main><h1>Press Releases</h1><h2 class="newsie-titler">Member announces a policy statement</h2><div class="bodycopy"><p>“This policy regarding Iran requires oversight and public accountability,” said Senator Test Example.</p></div><aside><time>September 15, 2026</time></aside></main>');assert.equal(row.publishedAt,'2026-11-09');assert.equal(row.publicationDay,undefined);assert.equal(row.evidence.length,1);
});
test('unreadable publications and staff descriptions never count as statements; repeated words retain additional citations',()=>{
 const text='Congress should require transparent oversight of the war in Iran before approving further funds.';const e={kind:'member_quote',text,attribution:'Synthetic fixture',context:'Synthetic fixture',start:0,end:text.length};
 const base={id:'office',memberId:member.id,title:'Synthetic fixture',url:member.url+'/news/a',publishedAt:'2026-11-09',source:'Press release',sourceRole:'office',body:text,fullText:text,evidence:[e]};
 const report=readableResults([{...base,id:'news',url:'https://www.cbsnews.com/news/synthetic-fixture',sourceRole:'reporting'},base,{...base,id:'unavailable',url:member.url+'/news/b',fullText:'',body:'Publication text unavailable. Open the original source.',evidence:[]},{...base,id:'staff',url:member.url+'/news/c',evidence:[{...e,kind:'publisher_description'}]}]);
 assert.equal(report.statements.length,1);assert.equal(report.statements[0].url,base.url);assert.equal(report.statements[0].additionalSources.length,1);assert.equal(report.unavailable.length,2);
});
test('broader discovery uses a real API contract, keeps credentials server-side and rejects arbitrary evidence hosts',async()=>{
 const original=globalThis.fetch;const old=process.env.BRAVE_SEARCH_API_KEY;process.env.BRAVE_SEARCH_API_KEY='synthetic-fixture-key';let requested;
 globalThis.fetch=async(u,options)=>{requested={url:new URL(String(u)),options};return Response.json({web:{results:[{url:'https://www.cbsnews.com/news/synthetic-fixture',description:'Snippet must never become an actual quote'},{url:'http://127.0.0.1/private'},{url:'https://untrusted.example/article'}]},query:{more_results_available:false}});};
 try{const result=await discoverWeb(member,'Iran',{from:'2026-10-21',to:'2026-11-21'},1,AbortSignal.timeout(1000));assert.equal(result.urls.length,1);assert.equal(requested.url.searchParams.get('freshness'),'2026-10-21to2026-11-21');assert.equal(requested.options.headers['X-Subscription-Token'],'synthetic-fixture-key');assert.ok(!result.requestUrl.includes('synthetic-fixture-key'));assert.equal(result.hasMore,false);assert.throws(()=>evidenceUrl('https://www.cbsnews.com.evil.example/a'));assert.throws(()=>evidenceUrl('https://user:secret@www.cbsnews.com/a'));assert.throws(()=>evidenceUrl('https://www.cbsnews.com:444/a'));
 }finally{globalThis.fetch=original;if(old===undefined)delete process.env.BRAVE_SEARCH_API_KEY;else process.env.BRAVE_SEARCH_API_KEY=old;}
});
test('an inaccessible original social post remains a separate original link, not an accessed citation',()=>{assert.deepEqual(originalPostLinks('<article><p>Reported statement.</p><a href="https://x.com/SyntheticMember/status/12345">Original post</a></article>'),['https://x.com/SyntheticMember/status/12345']);});
test('official biography portrait fallback is identity-bound and excludes group photographs and logos',()=>{
 const urls=officePortraits('<title>About Test Example</title><img src="/portrait.png"><img alt="Test Example with staff" src="/group.jpg"><img alt="Official logo" src="/logo.jpg">',member.url+'/about/',member);assert.deepEqual(urls,[member.url+'/portrait.png']);
});
test('date ranges have distinct discovery caches and bounds reach the request pipeline',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-date-search-')),'fixture.sqlite');const db=await import('../lib/db.ts');db.saveMember(member);const {searchCommunications}=await import('../lib/subject-search.ts');const original=globalThis.fetch;const calls=[];
 globalThis.fetch=async input=>{const u=new URL(String(input));calls.push(u);if(u.pathname==='/')return new Response('<link rel="https://api.w.org/" href="https://fixture.senate.gov/wp-json/">');if(u.pathname.endsWith('/types'))return Response.json({press_releases:{rest_base:'press_releases'}});if(u.pathname.endsWith('/press_releases'))return Response.json(['2026-10-20','2026-10-21','2026-11-21','2026-11-22'].map((day,i)=>({link:member.url+'/news/fixture-'+i,date:day+'T12:00:00',date_gmt:day+'T17:00:00',title:{rendered:'Synthetic date fixture '+i},content:{rendered:`<p>Senator Test Example released the following statement:</p><p>“The war in Iran requires oversight; this is synthetic fixture number ${i}.”</p>`}})),{headers:{'x-wp-totalpages':'1'}});return new Response('<h1>No supported archive</h1>');};
 try{const a=await searchCommunications(member.id,'Iran',true,1,{from:'2026-10-21',to:'2026-11-21'});assert.deepEqual(a.statements.map(s=>s.publicationDay),['2026-11-21','2026-10-21']);const b=await searchCommunications(member.id,'Iran',false,1,{from:'2026-11-22',to:'2026-11-22'});assert.equal(b.statements.length,1);assert.equal(b.statements[0].publicationDay,'2026-11-22');assert.ok(calls.some(u=>u.searchParams.get('after')==='2026-10-20T23:59:59'));assert.ok(calls.some(u=>u.searchParams.get('after')==='2026-11-21T23:59:59'));assert.equal(a.coverage.status,'partial');assert.ok(a.coverage.checks.some(c=>/Not configured/.test(c.message)));
 }finally{globalThis.fetch=original;}
});

test('a chief of staff introduction cannot assign a staff statement to the member',()=>{
 const body='WASHINGTON, DC — Allison Different, chief of staff to U.S. Senator Test Example, released the following statement:\n\n“Yesterday afternoon Senator Example was taken to hospital and is responding well to treatment.”';
 assert.deepEqual(extractEvidence(member,body),[]);
});

test('query-based official archive links remain eligible for discovery',async()=>{
 const {newsSections}=await import('../lib/discovery.ts');assert.deepEqual(newsSections('<a href="/news/documentquery.aspx?DocumentTypeID=123">Press Releases</a>',member.url),[member.url+'/news/documentquery.aspx?DocumentTypeID=123']);
});

test('advertised HTML office archives continue beyond the first two pages and preserve incomplete web status',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-html-search-')),'fixture.sqlite');const db=await import('../lib/db.ts');db.saveMember(member);const {searchCommunications}=await import('../lib/subject-search.ts');const original=globalThis.fetch;const calls=[];
 globalThis.fetch=async input=>{const u=new URL(String(input));calls.push(u.href);if(u.pathname==='/')return new Response('<a href="/news/archive?type=press">Press Releases</a>');if(u.pathname==='/news/archive'){const n=Number(u.searchParams.get('page')||1);return new Response(`<a href="/news/publication-${n}">Synthetic parliamentary publication number ${n}</a>${n<3?`<a rel="next" href="/news/archive?type=press&page=${n+1}">Next</a>`:''}`);}if(u.pathname.startsWith('/news/publication-')){const n=u.pathname.split('-').at(-1);return new Response(`<meta name="date" content="2026-11-09"><h1>Synthetic dated publication ${n}</h1><article><p>“The war in Iran requires congressional oversight and transparency; synthetic example ${n}.” said Senator Test Example.</p></article>`);}throw Error('Unexpected fixture '+u.href);};
 try{const first=await searchCommunications(member.id,'Iran',true,1,{from:'2026-10-21',to:'2026-11-21'});assert.equal(first.statements.length,2);assert.equal(first.coverage.hasMore,true);const second=await searchCommunications(member.id,'Iran',true,2,{from:'2026-10-21',to:'2026-11-21'});assert.equal(second.statements.length,1);assert.equal(second.coverage.hasMore,false);assert.equal(second.coverage.status,'partial');assert.ok(second.coverage.checks.some(c=>c.kind==='Broader web discovery'&&c.status==='failed'));assert.ok(calls.some(u=>u.includes('page=3')));
 }finally{globalThis.fetch=original;}
});

test('candidate limits retain every unfetched archive and search publication for continuation',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-candidate-queue-')),'fixture.sqlite');
 const db=await import('../lib/db.ts');db.saveMember(member);const {searchCommunications}=await import('../lib/subject-search.ts');const original=globalThis.fetch;
 for(const [mode,total,firstCount] of [['archive',25,24],['search',37,36]]){
  const calls=[];
  globalThis.fetch=async input=>{const u=new URL(String(input));calls.push(u.href);
   if(u.pathname==='/')return new Response(mode==='archive'?'<a href="/news/archive">Press Releases</a>':'<form action="/search"><input name="q"></form>');
   if(u.pathname==='/news/archive'||u.pathname==='/search')return new Response(Array.from({length:total},(_,i)=>`<a href="/news/${mode}-publication-${i}">Synthetic ${mode} publication number ${i}</a>`).join(''));
   if(u.pathname.startsWith('/news/'+mode+'-publication-'))return new Response(`<meta name="date" content="2026-11-09"><h1>Synthetic ${mode} publication</h1><article><p>“The ${mode} subject requires oversight and this is synthetic evidence number ${u.pathname.split('-').at(-1)}.” said Senator Test Example.</p></article>`);
   throw Error('Unexpected fixture URL '+u.href);
  };
  try{const first=await searchCommunications(member.id,mode,true,1);assert.equal(first.statements.length,firstCount);assert.equal(first.coverage.hasMore,true);
   const second=await searchCommunications(member.id,mode,true,2);assert.equal(second.statements.length,1);assert.equal(second.coverage.hasMore,false);
   assert.equal(new Set([...first.statements,...second.statements].map(s=>s.url)).size,total);
   assert.equal(calls.filter(u=>u.includes('-publication-')).length,total,'Previously fetched candidates must not be redundantly downloaded');
  }finally{globalThis.fetch=original;}
 }
});

test('an interrupted publisher search cursor is retried rather than silently exhausted',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-search-retry-')),'fixture.sqlite');const db=await import('../lib/db.ts');db.saveMember(member);const {searchCommunications}=await import('../lib/subject-search.ts');const original=globalThis.fetch;let attempts=0;
 globalThis.fetch=async input=>{const u=new URL(String(input));if(u.pathname==='/')return new Response('<form action="/search"><input name="q"></form>');if(u.pathname==='/search'){if(++attempts===1)return new Response('Synthetic unavailable source',{status:503});return new Response('<a href="/news/recovery-publication">Synthetic publication recovered after failed search</a>');}if(u.pathname==='/news/recovery-publication')return new Response('<meta name="date" content="2026-11-09"><h1>Synthetic recovered publication</h1><article><p>“Recovery requires retaining unfinished searches rather than declaring coverage complete.” said Senator Test Example.</p></article>');throw Error('Unexpected fixture '+u.href);};
 try{const first=await searchCommunications(member.id,'recovery',true,1);assert.equal(first.statements.length,0);assert.equal(first.coverage.hasMore,true);assert.ok(first.coverage.checks.some(c=>c.status==='failed'&&c.message==='HTTP 503'));const second=await searchCommunications(member.id,'recovery',true,2);assert.equal(second.statements.length,1);assert.equal(second.coverage.hasMore,false);assert.equal(attempts,2);}finally{globalThis.fetch=original;}
});
