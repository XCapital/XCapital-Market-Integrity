#!/usr/bin/env node
// Re-fetch the two third-party, finalized settlement executions featured in the demo.
// This command only reads public devnet RPC. It has no wallet or transaction sender.
const { createHash, createPublicKey, verify } = require('node:crypto');
const { DEVNET_GENESIS, RPC_URL, PROGRAM_ID, readMarket, verifyRawMarket } = require('../src/chain.js');

const CASES = [
  { market: 'EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw', signature: 'CeQ5hr2QH5DYaBHnt8MhBEpdNdLfs1sBDhtkUz3K3eKvmB8hQgMmnwLmdVHNiqCLQTk4Ke5U9EttejCspyCWepu' },
  { market: '8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ', signature: '67QqAKGEuEpdvSEky2zgbDm6kokoPsHyCEdL9W8fWQ37B3eHBSujoxR9um2nh7a2ntd9fU6BhcS26HDjiQU3F6Di' },
];

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes) {
  let n = 0n;
  for (const byte of bytes) n = (n << 8n) + BigInt(byte);
  let result = '';
  while (n > 0n) {
    result = alphabet[Number(n % 58n)] + result;
    n /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    result = '1' + result;
  }
  return result;
}

const discriminator = createHash('sha256').update('global:resolve_market').digest().subarray(0, 8);
const sides = ['YES','NO'].map((side, tag) => ({
  side, data: base58(Buffer.concat([discriminator, Buffer.from([tag])])),
}));

// Verify original Ed25519 signatures against serialized Solana message bytes.
function verifySignedMessage(wire, response, signature) {
  const serialized = Buffer.from(wire, 'base64');
  // Number of signers in a network-sized transaction is always below 128.
  const count = serialized[0];
  const signatures = response.transaction.signatures;
  if (!count || count > 19 || count !== signatures.length || signatures[0] !== signature) {
    throw new Error('Signature list mismatch');
  }
  const msg = serialized.subarray(1 + 64 * count);
  const versionPrefix = (msg[0] & 0x80) === 0 ? 0 : 1;
  if ((versionPrefix && msg[0] !== 0x80) || msg[versionPrefix] !== count) throw new Error('Invalid message header');
  let offset = versionPrefix + 3;
  // Decode the static key count short-vector before reading signer pubkeys.
  let keyCount = 0;
  let shift = 0;
  while (true) {
    if (offset >= msg.length || shift > 14) throw new Error('Invalid account-key vector');
    const byte = msg[offset++];
    keyCount += (byte & 127) * (2 ** shift);
    if (byte < 128) break;
    shift += 7;
  }
  const keys = response.transaction.message.accountKeys;
  if (keyCount !== keys.length || msg.length < offset + 32 * keyCount) throw new Error('Static key count mismatch');
  for (let i = 0; i < keyCount; i++) {
    const key = msg.subarray(offset + 32 * i, offset + 32 * (i + 1));
    if (base58(key) !== keys[i]) throw new Error('Signed account-key mismatch');
    if (i >= count) continue;
    const sig = serialized.subarray(1 + 64 * i, 1 + 64 * (i + 1));
    const spki = Buffer.concat([Buffer.from('302a300506032b6570032100','hex'), key]);
    const pubkey = createPublicKey({key: spki, type: 'spki', format: 'der'});
    if (base58(sig) !== signatures[i] || !verify(null, msg, pubkey, sig)) throw new Error('Invalid Ed25519 transaction signature');
  }
}

async function verifyExecution(record, target) {
  const { transaction: tx, wire, account } = record.raw;
  const market = await verifyRawMarket(account);
  if (!market.resolved || market.address !== target.market || market.checks.some(c => c.ok !== true)) {
    throw new Error('Account identity or resolution check failed');
  }
  if (tx.meta?.err !== null || !Number.isSafeInteger(tx.slot) || tx.slot < 1 || market.slot < tx.slot) {
    throw new Error('Missing successful settlement at or before the captured account slot');
  }
  verifySignedMessage(wire, tx, target.signature);
  const message = tx.transaction.message;
  const lookup = tx.meta.loadedAddresses;
  const keys = [...message.accountKeys, ...(lookup?.writable ?? []), ...(lookup?.readonly ?? [])];
  const instructions = [
    ...message.instructions.map((ix, i) => ({ix, outerIndex: i, depth: 1})),
    ...tx.meta.innerInstructions.flatMap(group => group.instructions.map(ix => ({
      ix, outerIndex: group.index, depth: ix.stackHeight,
    }))),
  ];
  const matched = instructions.filter(({ix}) =>
    keys[ix.programIdIndex] === PROGRAM_ID && keys[ix.accounts[0]] === market.authority &&
    keys[ix.accounts[1]] === target.market && sides.some(choice => choice.data === ix.data));
  if (matched.length !== 1) throw new Error('Expected one pm-AMM resolution of this market by its authority');
  const {ix, outerIndex, depth} = matched[0];
  const side = sides.find(choice => choice.data === ix.data).side;
  if (market.winningSide !== (side === 'YES' ? 1 : 2)) throw new Error('Instruction side disagrees with final account');
  if (!tx.meta.logMessages.includes('Program ' + PROGRAM_ID + ' success')) throw new Error('No successful pm-AMM execution log');
  return {
    market: market.address, name: market.name, authority: market.authority, marketId: market.marketId,
    signature: target.signature, slot: tx.slot, blockTime: tx.blockTime, accountSlot: market.slot,
    programId: PROGRAM_ID, instruction: 'resolve_market', outerInstructionIndex: outerIndex,
    stackHeight: depth, dataBase58: ix.data, winningSide: side, finalAccountSide: market.winningSide,
    explorer: 'https://explorer.solana.com/tx/' + target.signature + '?cluster=devnet',
  };
}

async function rpc(method, params = []) {
  const res = await fetch(RPC_URL, {method: 'POST', signal: AbortSignal.timeout(20000),
    headers: {'content-type':'application/json'}, body: JSON.stringify({jsonrpc:'2.0', id:1, method, params})});
  if (!res.ok) throw new Error(method + ' HTTP ' + res.status);
  const body = await res.json();
  if (body.error || !body.result) throw new Error(method + ' failed: ' + (body.error?.message ?? 'result unavailable'));
  return body.result;
}

async function capture() {
  if (await rpc('getGenesisHash') !== DEVNET_GENESIS) throw new Error('Unexpected cluster');
  const cases = [];
  for (const target of CASES) {
    const options = {commitment: 'finalized', maxSupportedTransactionVersion: 0};
    const [tx, binary, account] = await Promise.all([
      rpc('getTransaction', [target.signature, {...options, encoding:'json'}]),
      rpc('getTransaction', [target.signature, {...options, encoding:'base64'}]),
      readMarket(target.market),
    ]);
    if (binary.slot !== tx.slot || binary.transaction[1] !== 'base64') throw new Error('Inconsistent transaction encodings');
    const raw = {transaction: tx, wire: binary.transaction[0], account: account.raw};
    const proof = await verifyExecution({raw}, target);
    cases.push({proof, raw});
  }
  return {schema: 'xcapital.devnet-settlements/1', cluster: 'devnet', genesisHash: DEVNET_GENESIS,
    commitment: 'finalized', observedAt: new Date().toISOString(), rpc: RPC_URL, cases};
}

if (require.main === module) {
  capture().then(receipt => process.stdout.write(JSON.stringify(receipt, null, 2) + '\n'))
    .catch(error => {console.error(error.message); process.exitCode = 1;});
}
module.exports = {CASES, verifyExecution};
