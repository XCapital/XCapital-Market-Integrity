import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PublicKey} from '@solana/web3.js';
import {inspectProof} from '../scripts/lifecycle/verify.mjs';
import protocol from '../scripts/lifecycle/protocol.cjs';

const load=async()=>JSON.parse(await readFile(new URL('../public/evidence/lifecycle.json',import.meta.url),'utf8'));
test('all five instruction builders match the pinned official SDK including optional creator metadata',()=>{
  const keys=protocol.marketKeys(new PublicKey('6yfJGf8yiDgeXjg7TYrdYPgUfsWB91b2b3cbtYmzSaJn'),840000);
  const ixs=[...protocol.initialize(keys,840000,1800000000),protocol.buy(keys).at(-1),protocol.resolveYes(keys),protocol.claim(keys)];
  const hashes=ixs.map(x=>createHash('sha256').update(JSON.stringify([x.programId.toBase58(),x.keys.map(k=>[k.pubkey.toBase58(),k.isSigner,k.isWritable]),x.data.toString('hex')])).digest('hex'));
  assert.deepEqual(hashes,['36af0fb5596ee73bd2e72368f094c35f3dfb6cec342a83f939121b109efc9742','1ec6e9f4cc661c99ce17d27ec6b01781fc12455e9c1841ebb9e56d934d3b4083','d10247f77d090b2a9c4abb23d225b10309b12d4f2c78a8f7d224dd0d4fd117c7','75337837475475fa78817ef4977ef7f9b953453cdd8c531952909efd96060413','a14ce23586a864d44cb97a2fc6f4aa194028af137ed183d8eea90decf8deba83']);
});
test('published lifecycle verifies four signed transactions and exact winning payout',async()=>{
  const proof=await load();const result=await inspectProof(proof);
  assert.equal(result.claimRaw,proof.claimRaw);assert.ok(BigInt(result.claimRaw)>=7500000n);
});
test('changed signature, payout, market identity or settlement timing fails verification',async t=>{
  for(const [name,mutate] of Object.entries({
    signature:r=>{const b=Buffer.from(r.steps.trade.wire,'base64');b[4]^=1;r.steps.trade.wire=b.toString('base64');},
    payout:r=>{r.claimRaw='1';},identity:r=>{r.marketId++;},
    timing:r=>{r.steps.resolve.blockTime=r.steps.create.blockTime;},
    balances:r=>{r.steps.claim.postTokenBalances=r.steps.claim.preTokenBalances;},
    evidence:r=>{r.ruleEvidence.sources[0].txCount=2999;},
  }))await t.test(name,async()=>{const r=await load();mutate(r);await assert.rejects(inspectProof(r));});
});
