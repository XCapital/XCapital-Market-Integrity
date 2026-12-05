import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createApi} from '../src/api.js';
import {RPC_URL} from '../src/chain.js';

const receipt = JSON.parse(await readFile(new URL('../public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json',import.meta.url)));
const endpoint = new URL('https://audit.test/api/guard');
for (const [key,value] of Object.entries({market:receipt.market.address,authority:receipt.market.authority,side:'NO'})) {
  endpoint.searchParams.set(key,value);
}

test('the guard API restricts the proposal fields and HTTP method before making a network request',async () => {
  let requests = 0;
  const api = createApi({fetchImpl:async () => {requests++; throw new Error('Unexpected upstream request');}});
  assert.equal((await api(new Request(endpoint,{method:'POST'}))).status,405);
  for (const [key,value] of [['market',receipt.market.address],['rpcUrl','https://arbitrary.invalid'],['side','YES']]) {
    const url = new URL(endpoint);
    url.searchParams.append(key,value);
    assert.equal((await api(new Request(url))).status,400);
  }
  for (const key of ['market','authority','side']) {
    const url = new URL(endpoint);
    url.searchParams.delete(key);
    assert.equal((await api(new Request(url))).status,400);
  }
  assert.equal(requests,0);
});

test('the guard API returns an uncached HOLD for the original market and issues no Coinbase request',async () => {
  const calls = [];
  const api = createApi({fetchImpl:async (target,options) => {
    assert.equal(target,RPC_URL);
    const {id,method} = JSON.parse(options.body);
    calls.push(method);
    assert.ok(['getGenesisHash','getMultipleAccounts'].includes(method));
    return Response.json({jsonrpc:'2.0',id,result:method==='getGenesisHash'?receipt.raw.genesisHash:receipt.raw.accounts});
  }});
  const response = await api(new Request(endpoint));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  const decision = await response.json();
  assert.equal(decision.decision,'HOLD');
  assert.equal(decision.code,'POLICY_INVALID');
  assert.equal(decision.instruction,null);
  assert.deepEqual(calls,['getGenesisHash','getMultipleAccounts']);
});
