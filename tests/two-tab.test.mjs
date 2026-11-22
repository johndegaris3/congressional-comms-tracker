import test from 'node:test';
import assert from 'node:assert/strict';
import {searchTerms,searchForm,relevantText} from '../lib/subject-search.ts';
import {senateAssignments,attachLeadership,houseAssignments} from '../lib/member-metadata.ts';
const member={id:'S001',name:'Test Example',url:'https://example.senate.gov',chamber:'Senate'};
test('subject search expands only disclosed related terms and uses office GET forms',()=>{
 assert.deepEqual(searchTerms('Iran'),['iran','iranian','tehran']);
 assert.equal(relevantText('Iranian policy',searchTerms('iran')),true);assert.equal(relevantText('Economic turmoil',['oil']),false);assert.equal(relevantText('Oil prices',['oil']),true);
 assert.equal(searchForm('<form action="/search"><input name="search_api_fulltext"></form>',member.url,'energy'),member.url+'/search?search_api_fulltext=energy');
 assert.equal(searchForm('<form action="https://other.senate.gov/search"><input name="q"></form>',member.url,'oil'),null);
 assert.equal(searchForm('<form method="post"><input name="q"></form>',member.url,'oil'),null);
});
test('Senate assignment leadership remains attached to the relevant committee',()=>{
 const html='<div><a name="Example"><a href="https://example.senate.gov">Example, Test</a></a></div><div><ul><li><strong>Committee on Testing</strong><ul><li>Subcommittee A <span>(Ranking)</span></li></ul></li></ul></div>';
 const row=senateAssignments([member],html)[0];assert.equal(row.assignmentsAvailable,true);assert.deepEqual(row.committees,[{name:'Committee on Testing',role:undefined},{name:'Subcommittee A',role:'Ranking'}]);
});
test('committee chair listings do not become congressional leadership',()=>{
 const rows=attachLeadership([member],'<main><div><strong>Chair</strong><a href="https://example.senate.gov">Example</a></div><div><strong>Democratic Whip</strong><a href="https://example.senate.gov">Example</a></div></main>','Senate');assert.deepEqual(rows[0].leadership,['Democratic Whip']);
});

test('publisher calendar dates survive a UTC midnight boundary',async()=>{
 const {parseArticle}=await import('../lib/discovery.ts');
 const row=parseArticle(member,'https://example.senate.gov/news/release','<meta property="article:published_time" content="2026-10-28T01:39:42Z"><main><h1>Publication calendar date test</h1><div class="date">October 27, 2026</div><article><p>This publisher text is sufficiently long to be retrieved as a real dated article in the parser test.</p></article></main>');
 assert.equal(row.publishedAt,'2026-10-28T01:39:42.000Z');assert.equal(row.publicationDay,'2026-10-27');
});

test('a subject search cannot overwrite the cached recent-feed result set',async()=>{
 const {mkdtempSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'tracker-cache-')),'cache.sqlite');
 const db=await import('../lib/db.ts');const discovery=await import('../lib/discovery.ts');db.saveMember({...member,id:'S000001'});
 const base={memberId:'S000001',title:'Test publication',body:'Test parser fixture',publishedAt:'2026-10-27',precision:'date',source:'Official publication',subject:'Other',verification:'Official publication',provenance:'Test fixture only',retrievedAt:new Date().toISOString(),textKind:'publisher_excerpt'};
 db.saveStatement({...base,id:'recent',url:member.url+'/news/recent'});db.saveStatement({...base,id:'archive',url:member.url+'/news/archive',publishedAt:'2025-01-01'});
 const report={memberId:'S000001',status:'complete',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),checks:[],retrieved:1,skipped:0,cached:false,scope:'Recent',recordIds:['recent']};
 db.setMetadata('recentDiscovery:v3:S000001',report);db.setMetadata('discovery:S000001',{...report,scope:'Subject',recordIds:['archive']});
 const coverage=await discovery.discoverMember('S000001');assert.equal(coverage.scope,'Recent');assert.deepEqual(discovery.memberResults('S000001',coverage).map(s=>s.id),['recent']);
});
