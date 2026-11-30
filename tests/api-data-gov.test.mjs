import test from 'node:test';
import assert from 'node:assert/strict';
import { apiDataGovConfigured, apiDataGovKey } from '../lib/api-data-gov.ts';
import { officialFetch } from '../lib/official-fetch.ts';

test('data.gov credentials stay in authenticated headers and placeholders are unconfigured', async () => {
 const originalKey=process.env.API_DATA_GOV_KEY;
 const originalFetch=globalThis.fetch;
 try {
  delete process.env.API_DATA_GOV_KEY;
  assert.equal(apiDataGovConfigured(),false);
  process.env.API_DATA_GOV_KEY='PASTE_HERE';
  assert.equal(apiDataGovConfigured(),false);
  assert.throws(()=>apiDataGovKey(),/Set API_DATA_GOV_KEY/);
  process.env.API_DATA_GOV_KEY='test-only-synthetic-credential';
  const requests=[];
  globalThis.fetch=async (url,options)=>{requests.push({url:String(url),options});return new Response('{}');};
  await officialFetch('https://api.congress.gov/v3/member?format=json');
  await officialFetch('https://www.senate.gov/general/contact_information/senators_cfm.xml');
  assert.equal(requests[0].options.headers['X-Api-Key'],process.env.API_DATA_GOV_KEY);
  assert.equal(requests[0].url.includes(process.env.API_DATA_GOV_KEY),false);
  assert.equal(new URL(requests[0].url).searchParams.has('api_key'),false);
  assert.equal(requests[0].options.redirect,'error');
  assert.equal(requests[1].options.headers['X-Api-Key'],undefined);
 } finally {
  globalThis.fetch=originalFetch;
  if(originalKey===undefined)delete process.env.API_DATA_GOV_KEY;
  else process.env.API_DATA_GOV_KEY=originalKey;
 }
});
