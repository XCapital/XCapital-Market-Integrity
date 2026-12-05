import { createRequire } from 'node:module';
import { writeFile, link, unlink, readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import bs58 from 'bs58';
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction
} from '@solana/web3.js';
import { formatGuardRule, prepareLocalGuardInstruction } from '../../src/settlement-guard.js';
import { fetchPrograms, sha256 } from './programs.mjs';
import { keysFor, localMintSetup, createMarket, tradeSide, claimWinnings } from './instructions.mjs';

const require = createRequire(import.meta.url);
const { LiteSVM, FailedTransactionMetadata } = require('litesvm');
const { getTransactionDecoder } = require('@solana/kit');
const seconds = () => Math.floor(Date.now() / 1000);
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));
const iso = (t) => new Date(t * 1000).toISOString();
const keyString = (pubkey) => pubkey.toBase58();

async function run() {
  const [threshold, output] = process.argv.slice(2);
  if (!output || !/^(?:0|[1-9]\d{0,5})\.\d{2}$/u.test(threshold))
    throw Error('Usage: local-run.mjs USD_THRESHOLD OUTPUT.json');
  const vm = new LiteSVM();
  const programs = await fetchPrograms();
  for (const { elf, source } of programs) vm.addProgram(source.programId, elf);
  const payer = Keypair.generate(),
    mint = Keypair.generate(),
    id = randomInt(2 ** 46);
  const k = keysFor(payer.publicKey, id, mint.publicKey);
  const target = Math.ceil((seconds() + 330) / 60) * 60;
  const name = formatGuardRule({ minuteUTC: iso(target), threshold });
  assert.ok(name);
  const marketAddress = keyString(k.market),
    authority = keyString(k.authority);
  const steps = {};
  vm.airdrop(authority, 1000000000n);
  function time() {
    const c = vm.getClock();
    c.slot += 1n;
    c.unixTimestamp = BigInt(seconds());
    vm.setClock(c);
    return { slot: Number(c.slot), bankTime: Number(c.unixTimestamp) };
  }
  function info(pubkey) {
    const a = vm.getAccount(keyString(pubkey));
    if (!a.exists) return null;
    return {
      owner: a.programAddress,
      executable: a.executable,
      lamports: Number(a.lamports),
      space: Number(a.space),
      data: [Buffer.from(a.data).toString('base64'), 'base64']
    };
  }
  function balances() {
    function quantity(pk) {
      const a = info(pk);
      return a ? Buffer.from(a.data[0], 'base64').readBigUInt64LE(64).toString() : null;
    }
    return {
      collateral: quantity(k.collateral),
      vault: quantity(k.vault),
      yes: quantity(k.userYes),
      no: quantity(k.userNo)
    };
  }
  function snapshot() {
    const bank = time(),
      keys = [k.market, k.vault, k.yes, k.no];
    return {
      raw: {
        cluster: 'local-validator',
        runtime: 'litesvm',
        genesisHash: null,
        localCollateralMint: keyString(k.mint),
        address: marketAddress,
        keys: keys.map(keyString),
        accounts: { context: { slot: bank.slot }, value: keys.map(info) }
      },
      bankTime: bank.bankTime
    };
  }
  function send(stage, ixs, signers = [payer]) {
    const { slot, bankTime } = time(),
      before = balances();
    vm.expireBlockhash();
    const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: vm.latestBlockhash() }).add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
      ...ixs
    );
    tx.sign(...signers);
    assert.ok(tx.verifySignatures());
    const wire = tx.serialize(),
      signature = bs58.encode(tx.signature);
    const meta = vm.sendTransaction(getTransactionDecoder().decode(wire));
    if (meta instanceof FailedTransactionMetadata)
      throw Error(stage + ' failed. ' + meta.meta().logs().join('\n'));
    assert.equal(bs58.encode(meta.signature()), signature);
    const record = {
      signature,
      wire: wire.toString('base64'),
      slot,
      blockTime: bankTime,
      logs: meta.logs(),
      computeUnits: Number(meta.computeUnitsConsumed()),
      balances: { before, after: balances() }
    };
    steps[stage] = record;
    console.log(stage, signature, 'local slot', slot, 'at', iso(bankTime), record.balances.after);
    return record;
  }
  send('setup', localMintSetup(k, mint, vm.minimumBalanceForRentExemption(82n)), [payer, mint]);
  send('create', createMarket(k, id, target, name));
  send('buyYes', tradeSide(k, 'YES', true));
  send('buyNo', tradeSide(k, 'NO', false));
  const created = snapshot();
  const input = { marketAddress, authority, expectedName: name };
  const guard = (bank, proposedSide) =>
    prepareLocalGuardInstruction(
      { ...input, proposedSide },
      {
        readLocalAccount: async () => bank.raw,
        localBankTime: bank.bankTime,
        fetchImpl: globalThis.fetch
      }
    );
  const early = await guard(created, 'YES');
  assert.equal(early.code, 'WINDOW_OPEN', early.reason);
  assert.equal(early.instruction, null);
  assert.ok(seconds() < target, 'Signed creation and early HOLD must precede the observation');
  const checkpoint = {
    scope: 'local-validator',
    marketAddress,
    authority,
    ruleName: name,
    minuteUTC: iso(target),
    startsInSeconds: target - seconds(),
    signedCreate: steps.create.signature,
    early: { code: early.code, bankTime: created.bankTime },
    steps
  };
  console.log('PRECOMMITTED', JSON.stringify({ ...checkpoint, steps: undefined }));
  const until = target + 65;
  while (seconds() < until) await delay(Math.min(10000, (until - seconds()) * 1000));
  let ready, pre, wrong;
  // A just-closed minute can take time to reach both published Coinbase interfaces.
  for (let attempt = 0; attempt < 7; attempt++) {
    pre = snapshot();
    let result = await guard(pre, 'YES');
    if (result.code === 'SIDE_MISMATCH') {
      wrong = result;
      result = await guard(pre, 'NO');
    }
    if (result.decision === 'READY') {
      ready = result;
      break;
    }
    console.log('Waiting for complete post-close evidence', result.code);
    await delay(10000);
  }
  assert.ok(
    ready?.instruction && ready.proof && ready.mode === 'local-svm',
    'No qualifying local Guard decision'
  );
  const { keys, dataHex, programId } = ready.instruction;
  const ix = new TransactionInstruction({
    programId: new PublicKey(programId),
    keys: keys.map((key) => ({ ...key, pubkey: new PublicKey(key.pubkey) })),
    data: Buffer.from(dataHex, 'hex')
  });
  const resolved = send('resolve', [ix]);
  const post = snapshot();
  const accountBytes = Buffer.from(post.raw.accounts.value[0].data[0], 'base64');
  assert.equal(accountBytes[312], 1);
  assert.equal(accountBytes[313], ready.proposedSide === 'YES' ? 1 : 2);
  const paid = send('claim', [claimWinnings(k)]);
  const gain = BigInt(paid.balances.after.collateral) - BigInt(paid.balances.before.collateral);
  const winning = BigInt(paid.balances.before[ready.proposedSide.toLowerCase()]);
  assert.ok(gain > 0n);
  assert.equal(gain, winning);
  const packet = {
    ...ready.proof,
    scope: 'local-validator',
    runtime: {
      name: 'LiteSVM',
      version: '1.6.3',
      programs: programs.map((p) => p.source),
      wallClock:
        'Host UTC advanced in real time; local slots increment per action. Local signatures and slots have no public finality.'
    },
    marketId: String(id),
    collateralMint: keyString(k.mint),
    mintDecimals: 6,
    collateralLabel: 'Locally issued six-decimal SPL test collateral',
    pre,
    created,
    early: { ...created, decision: early },
    ready: { ...ready, proof: undefined },
    wrongSide: wrong ?? null,
    settlement: {
      signature: resolved.signature,
      transaction: {
        slot: resolved.slot,
        blockTime: resolved.blockTime,
        transaction: [resolved.wire, 'base64'],
        meta: { err: null, logMessages: resolved.logs }
      }
    },
    post,
    postClaim: snapshot(),
    steps,
    payoutRaw: String(gain),
    payoutCollateral: keyString(k.mint)
  };
  const dst = resolve(output),
    tmp = dst + '.tmp-' + process.pid;
  const bytes = Buffer.from(JSON.stringify(packet, null, 2) + '\n');
  await writeFile(tmp, bytes, { flag: 'wx' });
  try {
    await link(tmp, dst);
  } finally {
    await unlink(tmp);
  }
  console.log(
    'Verified local Guard resolution and redemption',
    ready.proposedSide,
    String(gain),
    'sha256',
    sha256(await readFile(dst))
  );
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
