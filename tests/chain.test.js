import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COLLATERAL_MINT, DEVNET_GENESIS, listMarkets, PROGRAM_ID, readMarket, verifyRawMarket } from '../src/chain.js';

const archive = JSON.parse(await readFile(new URL('../public/evidence/pm-amm-devnet-market.json', import.meta.url), 'utf8'));
const { raw } = archive;
const info = raw.accounts.value[0];
function mockRpc(respond) {
  return async (_url, request) => {
    const { jsonrpc, id, method, params } = JSON.parse(request.body);
    assert.equal(jsonrpc, '2.0');
    const result = respond(method, params);
    return Response.json({ jsonrpc, id, result });
  };
}
function changeBytes(accountIndex, offset, to) {
  const changed = structuredClone(raw);
  const account = changed.accounts.value[accountIndex];
  const bytes = Buffer.from(account.data[0], 'base64');
  bytes[offset] = to ?? (bytes[offset] ^ 1);
  account.data[0] = bytes.toString('base64');
  return changed;
}

test('captured finalized market replays identity, SPL custody and the resolved NO side', async () => {
  const market = await verifyRawMarket(raw);
  assert.equal(market.name, 'SOL up or down? 15m round');
  assert.equal(market.resolved, true);
  assert.equal(market.winningSide, 2);
  assert.equal(market.vaultBalanceRaw, '50000000');
  assert.equal(market.collateralMint, COLLATERAL_MINT);
  assert.equal(market.vaultAddress, raw.keys[1]);
  assert.equal(market.yesMint, raw.keys[2]);
  assert.equal(market.noMint, raw.keys[3]);
  assert.ok(market.checks.every(check => check.ok === true));
});

test('read uses the intended genesis and a single finalized bank for all four linked accounts', async () => {
  const seen = [];
  const fetchImpl = mockRpc((method, params) => {
    seen.push(method);
    if (method === 'getGenesisHash') return DEVNET_GENESIS;
    assert.equal(method, 'getMultipleAccounts');
    assert.deepEqual(params, [raw.keys, {commitment: 'finalized', encoding: 'base64'}]);
    return raw.accounts;
  });
  const market = await readMarket(raw.address, { rpcUrl: 'https://test.invalid', fetchImpl });
  assert.equal(market.slot, raw.accounts.context.slot);
  assert.equal(market.programId, PROGRAM_ID);
  assert.deepEqual(seen, ['getGenesisHash','getMultipleAccounts']);
});

test('rejects wrong networks, keys, owners, discriminators, malformed layouts and missing accounts', async () => {
  await assert.rejects(readMarket('00', {}), /address/);
  await assert.rejects(readMarket(raw.address, { fetchImpl: mockRpc(() => 'mainnet') }), /genesis/);
  const wrongOwner = structuredClone(raw);
  wrongOwner.accounts.value[0].owner = raw.address;
  await assert.rejects(verifyRawMarket(wrongOwner), /owner/);
  await assert.rejects(verifyRawMarket(changeBytes(0, 0)), /discriminator/);
  const incomplete = structuredClone(raw);
  incomplete.accounts.value[1] = null;
  await assert.rejects(verifyRawMarket(incomplete), /not found/);
  const short = structuredClone(raw);
  short.accounts.value[0].data[0] = 'AA==';
  await assert.rejects(verifyRawMarket(short), /length/);
  const wrongKeys = structuredClone(raw);
  wrongKeys.keys[1] = wrongKeys.keys[0];
  await assert.rejects(verifyRawMarket(wrongKeys), /lookup keys/);
});

test('flags wrong PDAs, authority, mint, vault state, outcome mint decimals and stale side flags', async () => {
  for (const [index, offset, check] of [[0, 314, 'market-pda'], [0, 48, 'mint-identity'], [1, 32, 'vault-link'], [1, 0, 'vault-link'], [1, 108, 'vault-link'], [2, 44, 'outcome-mints'], [0, 312, 'side-consistency']]) {
    const market = await verifyRawMarket(changeBytes(index, offset));
    assert.equal(market.checks.find(item => item.id === check)?.ok, false, check);
    if (['market-pda', 'vault-link', 'mint-identity'].includes(check)) assert.equal(market.vaultBalanceRaw, null);
  }
});

test('directory uses program owner, data size, discriminator and collateral filters at finalized commitment', async () => {
  const fetchImpl = mockRpc((method, params) => {
    if (method === 'getGenesisHash') return DEVNET_GENESIS;
    assert.equal(method, 'getProgramAccounts');
    const [program, options] = params;
    assert.equal(program, PROGRAM_ID);
    assert.equal(options.withContext, true);
    assert.equal(options.commitment, 'finalized');
    assert.equal(options.filters[0].dataSize,443);
    assert.deepEqual(options.filters[2], {memcmp:{offset:48,bytes:COLLATERAL_MINT}});
    return {context:raw.accounts.context,value:[{pubkey:raw.address,account:info}]};
  });
  const list = await listMarkets({fetchImpl});
  assert.equal(list.total,1);
  assert.equal(list.markets[0].address,raw.address);
  await assert.rejects(listMarkets({limit:101,fetchImpl}), /limit/);
});

import {listRegistry} from '../src/chain.js';
test('full directory includes all matching collateral types and reads one compact finalized bank',async()=>{
  const bytes=Buffer.from(info.data[0],'base64').subarray(176,379);
  const row={pubkey:raw.address,account:{...info,space:443,data:[bytes.toString('base64'),'base64']}};
  function transport(rows) { return mockRpc((method,params)=>{
    if(method==='getGenesisHash') return DEVNET_GENESIS;
    assert.equal(method,'getProgramAccounts');assert.equal(params[0],PROGRAM_ID);
    assert.equal(params[1].commitment,'finalized');assert.equal(params[1].filters.length,2);
    assert.deepEqual(params[1].dataSlice,{offset:176,length:203});
    return {context:raw.accounts.context,value:rows};
  }); }
  const directory=await listRegistry({fetchImpl:transport([row])});
  assert.equal(directory.total,1);assert.equal(directory.markets[0].name,'SOL up or down? 15m round');
  assert.equal(directory.markets[0].winningSide,2);assert.equal(directory.slot,raw.accounts.context.slot);
  await assert.rejects(listRegistry({fetchImpl:transport([row,row])}),/duplicate/);
  await assert.rejects(listRegistry({fetchImpl:transport([{...row,pubkey:[row.pubkey]}])}),/Invalid/);
});

test('RPC requests work with Worker redirect semantics and never follow a provider redirect',async()=>{
  let calls=0;
  const fetchImpl=async(url,options)=>{
    calls++;assert.equal(options.redirect,'manual');
    return new Response(null,{status:307,headers:{Location:'https://other.invalid/'}});
  };
  await assert.rejects(listRegistry({fetchImpl}),/getGenesisHash: HTTP 307/);
  assert.equal(calls,1);
});
