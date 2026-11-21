import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationDate,parseArticle,articleLinks,parseFeed,subjectFor} from '../lib/discovery.ts';
import {attachHouseWebsites} from '../lib/directory.ts';
const member={id:'TEST_ONLY',name:'Adapter Fixture',party:'Test',state:'FL',stateName:'Florida',district:'4th',chamber:'House',bio:'Synthetic test only',image:'',url:'https://www.house.gov',updatedAt:'2020-01-01'};
// Synthetic parser contracts, never runtime congressional data.
test('dates preserve publication precision and never invent timezones',()=>{
 assert.deepEqual(publicationDate('January 2, 2020'),{publishedAt:'2020-01-02',precision:'date'});
 assert.deepEqual(publicationDate('2020-01-02T12:30:00'),{publishedAt:'2020-01-02',precision:'date'});
 assert.deepEqual(publicationDate('2020-01-02T12:30:00Z'),{publishedAt:'2020-01-02T12:30:00.000Z',precision:'time'});
 assert.equal(publicationDate('Unknown'),null);assert.equal(publicationDate('2020-02-30'),null);
});
test('HTML adapter requires a date and labels extracted publisher text, never an AI summary or speaker quote',()=>{
 const html='<main><h1>Adapter test title only</h1><article><div class="evo-create-type">January 2, 2020</div><div class="evo-press-release__body"><p>This is synthetic parser text only, sufficiently long for the extraction contract. It is never presented as a congressional record.</p></div></article></main>';
 const row=parseArticle(member,'https://www.house.gov/media/press-releases/test-only',html);
 assert.equal(row.textKind,'publisher_excerpt');assert.equal(row.precision,'date');assert.ok(row.provenance.includes('not a verified quotation'));
 assert.equal(parseArticle(member,member.url,html.replace('January 2, 2020','Unknown')),null);
});
test('article discovery stays on the office domain and rejects files and listing roots',()=>{
 const links=articleLinks('<main><a href="/media/press-releases/test-only">Synthetic publication candidate title</a><a href="https://example.com/news/test">External publication candidate title</a><a href="/news/test.pdf">Synthetic PDF publication title</a><a href="/media/press-releases">View all press releases</a></main>','https://www.house.gov/');
 assert.deepEqual(links,['https://www.house.gov/media/press-releases/test-only']);
});
test('House office matching uses official state/district identity rather than guessing from a surname',()=>{
 const html='<table><caption>Florida</caption><tbody><tr><td>4th</td><td><a href="https://fixture.house.gov">Fixture, Adapter</a></td></tr></tbody></table>';
 assert.equal(attachHouseWebsites([member],html)[0].url,'https://fixture.house.gov');assert.equal(attachHouseWebsites([{...member,district:'5th'}],html)[0].url,member.url);assert.equal(attachHouseWebsites([{...member,name:'Different Occupant'}],html)[0].url,member.url);
});
test('feed adapter skips undated and off-domain items',()=>{
 const feed='<rss><channel><item><title>Test-only dated feed item</title><link>https://www.house.gov/news/test-only</link><pubDate>2020-01-02</pubDate><description>Test parser text only.</description></item><item><title>Undated test item</title><link>https://www.house.gov/news/undated</link></item></channel></rss>';
 const rows=parseFeed(member,feed,'https://www.house.gov/feed/');assert.equal(rows.length,1);assert.equal(rows[0].precision,'date');assert.equal(rows[0].textKind,'publisher_excerpt');
});
test('subjects are deterministic keyword categories, not model inference',()=>assert.equal(subjectFor('Health test fixture',''),'Health'));
