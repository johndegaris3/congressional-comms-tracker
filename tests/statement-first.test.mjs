import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {extractEvidence,termsFor,relevant,articleBody} from '../lib/statement-text.ts';
import {senateAssignments} from '../lib/member-metadata.ts';
import {attachHouseWebsites} from '../lib/directory.ts';
import {searchCommunications,nextPage} from '../lib/subject-search.ts';
const member={id:'T000001',name:'Test Member',party:'Test',state:'TS',district:'1st',chamber:'House',bio:'Synthetic fixture only',image:'',url:'https://fixture.house.gov',updatedAt:'2026-01-01',stateName:'Test State'};
test('exact member spans exclude another speaker and retain explicit joint attribution',()=>{
 const text='Congresswoman Test Member released the following statement:\n\n“Families need housing that is safe and affordable in every community.”\n\n“Another speaker owns these words and they must not be assigned to the member,” said Speaker Different.\n\nSenators Member and Other wrote a joint letter.\n\n“We request the records regarding housing policy and the new standards,” wrote the lawmakers.';
 const e=extractEvidence(member,text);assert.equal(e.length,2);assert.deepEqual(e.map(x=>x.kind),['member_quote','joint_statement']);for(const q of e)assert.equal(text.slice(q.start,q.end),q.text);assert.ok(!e.some(q=>q.text.includes('Another speaker')));
});
test('an article mentioning a member cannot turn staff narrative or an unrelated quotation into their own words',()=>{
 const text='Test Member attended a meeting about housing policy.\n\nStaff described the housing proposals and outlined the policy changes.\n\n“This quotation belongs to another person addressing the committee,” said Senator Different.';
 assert.deepEqual(extractEvidence(member,text),[]);assert.deepEqual(extractEvidence(member,'“This lengthy quotation belongs to a different senator, not the selected member,” said Senator Different. Test Member welcomed the comment.'),[]);
});
test('oil expansion is narrow and whole-word housing relevance excludes House and turmoil',()=>{
 assert.deepEqual(termsFor('oil'),['oil','petroleum','crude']);assert.equal(relevant('House passes a bill',termsFor('housing')),false);assert.equal(relevant('The economy is in turmoil',termsFor('oil')),false);assert.equal(relevant('Affordable mortgage lending',termsFor('housing')),true);
});
test('article text retains full relevant paragraphs and does not import navigation',()=>{
 const html='<nav><p>Housing navigation is not evidence.</p></nav><article>'+Array.from({length:8},(_,i)=>`<p>Paragraph ${i} contains source text long enough to be a meaningful published statement.</p>`).join('')+'</article>';
 const body=articleBody(html);assert.ok(body.includes('Paragraph 7'));assert.ok(!body.includes('navigation'));
});
test('vice-chair roles normalize out of committee names and official HTTP office links become HTTPS',()=>{
 const m={...member,chamber:'Senate',url:'https://fixture.senate.gov'};
 const [row]=senateAssignments([m],'<div><a name="Fixture"></a><a href="https://fixture.senate.gov">Member, Test</a></div><div><ul><li>Committee on Testing (Vice Chairman)</li></ul></div>');assert.deepEqual(row.committees,[{name:'Committee on Testing',role:'Vice Chairman'}]);
 const [house]=attachHouseWebsites([member],'<table><caption>Test State</caption><tbody><tr><td>1st</td><td><a href="http://fixture.house.gov/">Member, Test</a></td></tr></tbody></table>');assert.equal(house.url,'https://fixture.house.gov/');
});
test('pagination follows advertised same-source next links only',()=>{
 assert.equal(nextPage('<li class="pager__item--next"><a href="?q=housing&page=2">Next</a></li>','https://fixture.house.gov/search?q=housing&page=1'),'https://fixture.house.gov/search?q=housing&page=2');assert.equal(nextPage('<a rel="next" href="https://outside.example/">Next</a>','https://fixture.house.gov/search'),null);
});
test('real request pipeline paginates beyond first pages, preserves exact evidence, and excludes irrelevant body text',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-statement-')),'test.sqlite');const db=await import('../lib/db.ts');db.saveMember(member);
 const original=globalThis.fetch;const calls=[];
 globalThis.fetch=async input=>{const u=new URL(String(input));calls.push(u.href);
  if(u.pathname==='/')return new Response('<link rel="https://api.w.org/" href="https://fixture.house.gov/wp-json/">');
  if(u.pathname.endsWith('/types'))return Response.json({press_releases:{rest_base:'press_releases'}});
  if(u.pathname.endsWith('/press_releases')){const page=Number(u.searchParams.get('page'));const count=page<3?20:5;return Response.json(Array.from({length:count},(_,i)=>({id:page*100+i,link:`https://fixture.house.gov/news/publication-${page}-${i}`,date:'2026-01-02T12:00:00',date_gmt:'2026-01-02T17:00:00',title:{rendered:'Synthetic parser fixture'},content:{rendered:i===0?'<p>The House passed unrelated legislation. No matching subject appears in this publication.</p>':`<p>Congresswoman Test Member released the following statement:</p><p>“Our transport system needs reliable funding and safe bridges for every community. Synthetic publication ${page}-${i}.”</p>`}})),{headers:{'x-wp-totalpages':'3'}});}
  throw Error('Unexpected fixture request '+u.href);
 };
 try{const first=await searchCommunications(member.id,'transport',true,1);assert.equal(first.statements.length,38);assert.equal(first.coverage.hasMore,true);assert.ok(first.statements.every(s=>s.evidence.some(e=>e.kind==='member_quote')));
  const second=await searchCommunications(member.id,'transport',true,2);assert.equal(second.statements.length,4);assert.equal(second.coverage.hasMore,false);assert.ok(calls.some(s=>s.includes('page=3')));assert.ok(!calls.some(s=>s.includes('page=4')));
 }finally{globalThis.fetch=original;}
});


test('member search accepts middle initials, punctuation, diacritics and common first-name variants',async()=>{
 const {memberMatches}=await import('../lib/member-search.ts');
 assert.equal(memberMatches({name:'Adam B. Schiff'},'Adam Schiff'),true);assert.equal(memberMatches({name:'Charles E. Schumer'},'Chuck Schumer'),true);assert.equal(memberMatches({name:'André Carson'},'Andre Carson'),true);assert.equal(memberMatches({name:'James C. Justice'},'Jim Justice'),true);assert.equal(memberMatches({name:'Ann Wagner'},'Ann Other'),false);
});


test('discovery request bodies are bounded even for chunked input and invalid JSON objects are rejected',async()=>{
 const {readJsonBody}=await import('../lib/request-body.ts');
 await assert.rejects(()=>readJsonBody(new Request('http://localhost/test',{method:'POST',body:'x'.repeat(5000)})),RangeError);
 await assert.rejects(()=>readJsonBody(new Request('http://localhost/test',{method:'POST',body:'null'})),SyntaxError);
 assert.deepEqual(await readJsonBody(new Request('http://localhost/test',{method:'POST',body:'{"memberId":"T000001"}'})),{memberId:'T000001'});
});


test('another speaker’s relevant quote is not repackaged as a publisher description',async()=>{
 const {evidenceFor}=await import('../lib/statement-text.ts');
 assert.deepEqual(evidenceFor({body:'',fullText:'A House bill passed.\n\n“Survivors need housing and support to rebuild their lives,” said Congressman Other.',evidence:[]},['housing']),[]);
});

test('photo fallback uses the same official identity and caches a bounded JPEG',async()=>{
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-photo-')),'test.sqlite');const db=await import('../lib/db.ts');db.saveMember(member);
 const {GET}=await import('../app/api/member-photo/[id]/route.ts');const original=globalThis.fetch;const urls=[];
 globalThis.fetch=async u=>{urls.push(String(u));return String(u).includes('www.congress.gov')?new Response(null,{status:404}):new Response(new Uint8Array([255,216,...Array(510).fill(10),255,217]),{headers:{'content-type':'image/jpeg'}});};
 try{const r=await GET(new Request('http://localhost/api/member-photo/'+member.id),{params:Promise.resolve({id:member.id})});assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,514);assert.ok(urls.includes('https://bioguide.congress.gov/photo/T000001.jpg'));const bad=await GET(new Request('http://localhost/api/member-photo/X999999'),{params:Promise.resolve({id:'X999999'})});assert.equal(bad.status,404);}finally{globalThis.fetch=original;}
});


test('being the recipient of a letter does not make a member a co-author of its quotations',()=>{
 const body='Senators Alpha and Beta sent a letter to Congresswoman Test Member demanding answers about housing.\n\n“We demand that the housing program is administered transparently and fairly,” wrote the lawmakers.';
 assert.deepEqual(extractEvidence(member,body),[]);
});


test('a reproduced co-authored letter is labeled joint even without quotation marks',()=>{
 const body='Senators Test Member and Other signed a letter urging action.\n\nThe full text of the letter is below.\n\nDear Director,\n\nOur quantum computing research requires reliable public funding and transparent decisions.\n\nSincerely,';
 const e=extractEvidence(member,body);assert.equal(e.length,1);assert.equal(e[0].kind,'joint_statement');assert.equal(body.slice(e[0].start,e[0].end),e[0].text);
});


test('assigned committee fallback prioritizes the subject instead of directory order',async()=>{
 const {committeeScore}=await import('../lib/committee-sources.ts');assert.ok(committeeScore('environmentandpublicworks',['EPA'])>committeeScore('aging',['EPA']));assert.ok(committeeScore('bankinghousingandurbanaffairs',['housing'])>committeeScore('environmentandpublicworks',['housing']));
});
