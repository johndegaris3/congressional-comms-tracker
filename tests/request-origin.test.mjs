import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionOriginAllowed} from '../lib/request-origin.ts';
const allowed=(origin,target='http://localhost:3502/api/discover',publicOrigin='')=>collectionOriginAllowed(new Request(target,{headers:{origin}}),publicOrigin);
test('local browser origins accept aliases on the same port only',()=>{
 assert.equal(allowed('http://127.0.0.1:3502'),true);
 assert.equal(allowed('http://localhost:3502','http://127.0.0.1:3502/api/discover'),true);
 assert.equal(allowed('http://localhost:3503'),false);
 assert.equal(allowed('https://localhost:3502'),false);
 assert.equal(allowed('http://localhost.evil.test:3502'),false);
 assert.equal(allowed('http://evil.test:3502'),false);
 assert.equal(allowed('null'),false);
 assert.equal(allowed('http://localhost:3502/'),false);
});
test('configured public origins stay exact',()=>{
 assert.equal(allowed('https://tracker.example','http://localhost:3502/api/discover','https://tracker.example'),true);
 assert.equal(allowed('http://127.0.0.1:3502',undefined,'https://tracker.example'),false);
});
