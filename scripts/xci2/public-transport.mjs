import assert from 'node:assert/strict';
import { ComputeBudgetProgram, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import bs58 from 'bs58';
import { COLLATERAL_MINT, DEVNET_GENESIS, PROGRAM_ID, RPC_URL, TOKEN_PROGRAM, readMarket } from '../../src/chain.js';
import { parseGuardRule, prepareGuardInstruction } from '../../src/settlement-guard.js';
import protocol from '../lifecycle/protocol.cjs';

export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export const minimumLamports = 50_000_000; // Sponsor's per-market budget, including Metaplex metadata.
export const minimumCollateral = 60_000_000n; // 50 liquidity + 5 gross input on each side.

export async function rpc(method, params = []) {
  const response = await fetch(RPC_URL, {method:'POST', redirect:'error', signal:AbortSignal.timeout(18000),
    headers:{'content-type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0', id:1, method, params})});
  if (!response.ok) throw Error(`${method} returned HTTP ${response.status}`);
  const packet = await response.json();
  if (packet.id !== 1 || packet.jsonrpc !== '2.0' || packet.error || !Object.hasOwn(packet,'result'))
    throw Error(`${method}: ${packet.error?.message ?? 'invalid RPC response'}`);
  return packet.result;
}
export async function checkGenesis() { assert.equal(await rpc('getGenesisHash'), DEVNET_GENESIS, 'Expected Solana devnet genesis'); }

export function fundingGate({lamports, collateralRaw}) {
  return Number.isSafeInteger(lamports) && lamports >= minimumLamports && BigInt(collateralRaw) >= minimumCollateral;
}
export async function preflight(authority) {
  const publicKey = new PublicKey(authority);
  const ata = protocol.ata(publicKey, protocol.MINT).toBase58();
  await checkGenesis();
  const bank = await rpc('getMultipleAccounts', [[authority, ata, PROGRAM_ID, COLLATERAL_MINT], {commitment:'finalized',encoding:'jsonParsed'}]);
  const [payer, collateral, program, mint] = bank.value;
  assert.ok(program?.executable && mint?.owner === TOKEN_PROGRAM && mint.data.parsed.info.decimals === 6, 'Devnet program or mock mint unavailable');
  if (payer) assert.ok(payer.owner === '11111111111111111111111111111111' && !payer.executable, 'Invalid fee payer');
  const account = collateral?.data?.parsed?.info;
  if (collateral) assert.ok(collateral.owner === TOKEN_PROGRAM && account?.owner === authority && account.mint === COLLATERAL_MINT && account.state === 'initialized' && account.tokenAmount.decimals === 6, 'Invalid mock collateral ATA');
  const funds = {slot:bank.context.slot,authority,ata,lamports:payer?.lamports ?? 0,collateralRaw:account?.tokenAmount.amount ?? '0'};
  return {...funds,ready:fundingGate(funds),minimumLamports,minimumCollateralRaw:String(minimumCollateral)};
}

export async function snapshot(market) {
  const {raw, slot} = await readMarket(market);
  const bankTime = await rpc('getBlockTime', [slot]);
  assert.ok(Number.isSafeInteger(bankTime) && bankTime > 0);
  return {raw,bankTime};
}
export async function observedDecision(input) {
  let captured;
  const tappedFetch = async (url, opts = {}) => {
    const response = await fetch(url, opts);
    if (url === RPC_URL && opts.method === 'POST') {
      const request = JSON.parse(opts.body);
      if (request.method === 'getMultipleAccounts') {
        const body = await response.clone().json();
        captured = {address:input.marketAddress, genesisHash:DEVNET_GENESIS, keys:request.params[0], accounts:body.result};
      }
    }
    return response;
  };
  const decision = await prepareGuardInstruction(input,{fetchImpl:tappedFetch});
  if (decision.slot && captured) assert.equal(captured.accounts.context.slot,decision.slot);
  return {decision,raw:captured,bankTime:decision.bankTime};
}
export function approvedInstruction(ready, authority, market, ruleName) {
  const {instruction} = ready;
  assert.ok(ready.mode === 'live' && ready.decision === 'READY' && ready.code === 'READY' && ready.rule.name === ruleName);
  assert.ok(ready.proof?.scope === 'public-devnet' && ready.marketAddress === market && ready.authority === authority);
  assert.ok(['YES','NO'].includes(ready.proposedSide) && ready.expectedSide === ready.proposedSide);
  assert.equal(instruction?.programId, PROGRAM_ID);
  assert.equal(instruction.dataHex,'9b1750ad2e4a17ef' + (ready.expectedSide === 'YES' ? '00' : '01'));
  assert.deepEqual(instruction.keys,[{pubkey:authority,isSigner:true,isWritable:false},{pubkey:market,isSigner:false,isWritable:true}]);
  return new TransactionInstruction({programId:protocol.PROGRAM,keys:instruction.keys.map(key=>({...key,pubkey:new PublicKey(key.pubkey)})),data:Buffer.from(instruction.dataHex,'hex')});
}
export function makeTransaction(authority, blockhash, instructions) {
  return new Transaction({feePayer:authority,recentBlockhash:blockhash}).add(ComputeBudgetProgram.setComputeUnitLimit({units:1_400_000}),...instructions);
}
export async function recordStep({name, journal, instructions, payer, save}) {
  if (journal.steps[name]) return;
  await checkGenesis();
  let entry = journal.signed[name];
  if (!entry) {
    const {value:{blockhash,lastValidBlockHeight}} = await rpc('getLatestBlockhash',[{commitment:'confirmed'}]);
    const tx = makeTransaction(payer.publicKey,blockhash,instructions);
    tx.sign(payer);
    assert.ok(tx.verifySignatures());
    entry = {signature:bs58.encode(tx.signature),wire:tx.serialize().toString('base64'),lastValidBlockHeight};
    journal.signed[name] = entry;
    await save();
  }
  const tx = Transaction.from(Buffer.from(entry.wire,'base64'));
  assert.ok(tx.verifySignatures() && bs58.encode(tx.signature) === entry.signature);
  assert.deepEqual(tx.serializeMessage(),makeTransaction(payer.publicKey,tx.recentBlockhash,instructions).serializeMessage(), 'Journal instruction mismatch');
  for (let attempt=0; attempt<42; attempt++) {
    const saved = await rpc('getTransaction',[entry.signature,{encoding:'base64',commitment:'finalized',maxSupportedTransactionVersion:0}]);
    if (saved) {
      assert.equal(saved.meta?.err,null,`${name} failed on chain`);
      assert.deepEqual(saved.transaction,[entry.wire,'base64']);
      journal.steps[name] = {...saved,signature:entry.signature};
      await save();
      console.log(`${name} finalized at ${saved.slot}: ${entry.signature}`);
      return;
    }
    const status = (await rpc('getSignatureStatuses',[[entry.signature],{searchTransactionHistory:true}])).value[0];
    if (status?.err) throw Error(`${name} failed on chain: ${JSON.stringify(status.err)}`);
    if (!status && attempt === 0) {
      if (await rpc('getBlockHeight',[{commitment:'confirmed'}]) > entry.lastValidBlockHeight) throw Error(`${name} expired or history unavailable; inspect ${entry.signature} before recovery. No replacement signed.`);
      if (['create','buyYes','buyNo'].includes(name)) {
        const deadline = parseGuardRule(journal.ruleName)?.timestamp;
        assert.ok(Number.isSafeInteger(deadline) && Date.now() < deadline*1000,
          'Prospective trading window elapsed before submission. Retain the partial journal.');
      }
      if (name === 'resolve') {
        const age = Date.now() - journal.ready.bankTime*1000;
        assert.ok(age >= 0 && age < 120000, 'Guard observation expired. Inspect the signed resolution before any further submission.');
      }
      // A retry can only resubmit these identical signed bytes/signature.
      entry.submissionStarted = true;
      await save();
      await checkGenesis();
      const actual = await rpc('sendTransaction',[entry.wire,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:3}]);
      assert.equal(actual,entry.signature);
    }
    await pause(1800);
  }
  throw Error(`${name} still pending. Resume this journal with the same rule.`);
}
