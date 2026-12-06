import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import bs58 from 'bs58';
import { COLLATERAL_MINT, DEVNET_GENESIS, PROGRAM_ID, RPC_URL, TOKEN_PROGRAM } from '../src/chain.js';
import { checkedMessage } from '../src/guard-signed-message.js';

// A historical, externally created devnet position. Amounts below are raw six-decimal units.
const market = '8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ';
const wrapper = 'DUq696n6cmdxBbsggBAz83792mAwGZ3RAdEY7bj9Ss4i';
const yesMint = 'DFNB6ZoA43Dzdve8QqSftJh1d8jMGi9degwqPGZbMXRX';
const noMint = 'BdbGJrGrxx4fbjp8hijdYNGnhydJxFCfdRXYNueiFhBs';
const authority = 'Fb5wScKZAejJq25W6miCmfwg1cfhgnRyrtBYiw5s97bW';
const signatures = {
  create: '2rgDQ9fFgoiACnWpzppQKuyjdEdy5DxowPvkgbnq5tpaECDSyXvBvG5b7bNsSTq4ZxWVhqeaCzJSTHFZU5drTA3i',
  buy: '5Bf3SWTZkQz9jqWtqAMaUAFAHyB4zPip1vV6SRLG2TAsjT17Q2bJHZ1v8zZz4GGxvbeVVjdPkoh22ZYC5VMVFnB3',
  sell: '67fT8jWvtvpbFPFkHH9TzFMqbNddTat2P8str8iHUgREffNV7FGGysy3QQxYwqhNR1SrNHQSmqHk8v5EZmwxsbhh',
  resolve: '67QqAKGEuEpdvSEky2zgbDm6kokoPsHyCEdL9W8fWQ37B3eHBSujoxR9um2nh7a2ntd9fU6BhcS26HDjiQU3F6Di',
  settle: '4Yn6EFWf96AJtxeaS2d7PwAS6GGHLTeCbLePJ2XubVjnnAmbvxrPmfg848tGVTa31B163DR8TDFSNJWQwQzhTmbo',
};

function decodeStep(record, signature) {
  assert.equal(record.signature, signature);
  const tx = record.transaction;
  assert.equal(tx.meta.err, null);
  assert.equal(tx.transaction[1], 'base64');
  const msg = checkedMessage(tx.transaction[0], signature);
  const loaded = tx.meta.loadedAddresses;
  const keys = [...msg.staticAccountKeys.map(key => key.toBase58()), ...loaded.writable, ...loaded.readonly];
  const instructions = msg.compiledInstructions;
  const outer = instructions.find(ix => keys[ix.programIdIndex] === wrapper &&
    Array.from(ix.accountKeyIndexes).some(index => keys[index] === market));
  assert.ok(outer, 'Expected the signed wrapper call for this market');
  const group = tx.meta.innerInstructions.find(item => item.index === instructions.indexOf(outer));
  assert.ok(group, 'Missing recorded inner instructions');
  const inner = group.instructions.map(ix => ({program: keys[ix.programIdIndex],
    accounts: ix.accounts.map(index => keys[index]), data: Buffer.from(bs58.decode(ix.data))}));
  assert.ok(inner.some(ix => ix.program === PROGRAM_ID && ix.accounts.includes(market)), 'Missing pm-AMM invocation');
  return {tx, keys, outer, inner};
}

function balance(step, phase, account, mint, owner) {
  const matches = step.tx.meta[phase + 'TokenBalances'].filter(row => step.keys[row.accountIndex] === account);
  assert.equal(matches.length, 1, 'Expected one ' + phase + ' balance for ' + account);
  const [row] = matches;
  assert.equal(row.mint, mint);
  assert.equal(row.owner, owner);
  assert.equal(row.uiTokenAmount.decimals, 6);
  return BigInt(row.uiTokenAmount.amount);
}

export function verifySettlementPosition(packet) {
  assert.equal(packet.schema, 'xcapital.settlement-position/1');
  assert.equal(packet.market, market);
  assert.equal(packet.cluster, 'devnet');
  assert.equal(packet.genesisHash, DEVNET_GENESIS);
  assert.equal(packet.commitment, 'finalized');
  const steps = Object.fromEntries(Object.entries(signatures).map(([name, signature]) =>
    [name, decodeStep(packet.steps[name], signature)]));
  const {create, buy, sell, resolve, settle} = steps;
  const slots = Object.values(steps).map(step => step.tx.slot);
  assert.ok(slots.every((slot, index) => Number.isSafeInteger(slot) && (!index || slot > slots[index - 1])));
  assert.ok(Buffer.from(create.outer.data).includes(Buffer.from('Will SOL be >= $72.30 on Coinbase at 10:35 UTC, 2 Dec 2026?')));
  const resolution = resolve.inner.find(ix => ix.program === PROGRAM_ID && ix.data.toString('hex') === '9b1750ad2e4a17ef01');
  assert.deepEqual(resolution?.accounts, [authority, market], 'The recorded pm-AMM resolution must be NO');
  const claim = settle.inner.find(ix => ix.program === PROGRAM_ID && ix.data.toString('hex').startsWith('a1d7183b0eecf2dd'));
  assert.deepEqual(claim?.accounts.slice(0, 5), [authority, market, COLLATERAL_MINT, yesMint, noMint]);
  const [, , , , , vault, yesAccount, noAccount, recipient] = claim.accounts;
  assert.equal(balance(buy, 'pre', yesAccount, yesMint, authority), 0n);
  assert.equal(balance(buy, 'post', yesAccount, yesMint, authority), 9255607n);
  assert.equal(balance(sell, 'pre', yesAccount, yesMint, authority), 9255607n);
  const position = balance(sell, 'post', yesAccount, yesMint, authority);
  assert.equal(position, 4627804n);
  assert.equal(balance(settle, 'pre', yesAccount, yesMint, authority), position);
  assert.equal(balance(settle, 'pre', noAccount, noMint, authority), 0n);
  const burns = settle.inner.filter(ix => ix.program === TOKEN_PROGRAM && ix.data[0] === 8);
  assert.equal(burns.length, 1);
  assert.deepEqual(burns[0].accounts, [yesAccount, yesMint, authority]);
  assert.equal(burns[0].data.readBigUInt64LE(1), position);
  for (const address of [yesAccount, noAccount]) {
    assert.ok(settle.inner.some(ix => ix.program === TOKEN_PROGRAM && ix.data.equals(Buffer.from([9])) && ix.accounts[0] === address));
    assert.ok(!settle.tx.meta.postTokenBalances.some(row => settle.keys[row.accountIndex] === address));
  }
  for (const [address, owner] of [[vault, market], [recipient, authority]]) {
    assert.equal(balance(settle, 'post', address, COLLATERAL_MINT, owner), balance(settle, 'pre', address, COLLATERAL_MINT, owner));
  }
  assert.ok(settle.tx.meta.logMessages.includes('Program log: Settled: 0 USDC paid, 4627804 losing burned, accounts closed'));
  return {market, outcome: 'NO', burnedYesRaw: position.toString(), paidCollateralRaw: '0', settlementSlot: settle.tx.slot};
}

async function rpc(method, params = []) {
  const response = await fetch(RPC_URL, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({jsonrpc:'2.0', id:1, method, params}), signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error('Public devnet RPC HTTP ' + response.status);
  const body = await response.json();
  if (body.error || body.result == null) throw new Error('No public devnet result for ' + method);
  return body.result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const packet = JSON.parse(await readFile(new URL('../public/evidence/settlement-position.json', import.meta.url)));
  const options = process.argv.slice(2);
  assert.ok(!options.length || (options.length === 1 && options[0] === '--live'), 'Usage: verify-settlement-position.mjs [--live]');
  const original = verifySettlementPosition(packet);
  if (options.includes('--live')) {
    assert.equal(await rpc('getGenesisHash'), packet.genesisHash);
    const steps = {};
    for (const [name, signature] of Object.entries(signatures)) {
      steps[name] = {signature, transaction: await rpc('getTransaction', [signature, {
        encoding:'base64', commitment:'finalized', maxSupportedTransactionVersion:0}])};
      assert.deepEqual(steps[name].transaction, packet.steps[name].transaction, 'Archived RPC transaction differs from finalized history: ' + name);
    }
    assert.deepEqual(verifySettlementPosition({...packet, steps}), original);
  }
  console.log(JSON.stringify(original));
  console.log(options.length ? 'Five transactions independently read from finalized Solana devnet.' : 'Five signed transactions verified against archived devnet metadata. Use --live to check against public RPC.');
}
