import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import bs58 from 'bs58';
import { PublicKey, Transaction } from '@solana/web3.js';
import { keysFor } from './instructions.mjs';
import { fetchPrograms, readCachedPrograms } from './programs.mjs';

const require = createRequire(import.meta.url);
const { LiteSVM, FailedTransactionMetadata } = require('litesvm');
const { getTransactionDecoder } = require('@solana/kit');
const order = ['setup', 'create', 'buyYes', 'buyNo', 'resolve', 'claim'];

// Reads ELF bytes from the public finalized RPC, then executes the saved signed wires
// only in a new in-memory VM. No secret key, RPC transaction submitter or token faucet.
export async function replayRuntime(packet, elfDirectory) {
  assert.equal(packet.schema, 'xcapital.settlement-guard-proof/1');
  assert.equal(packet.scope, 'local-validator');
  assert.equal(packet.runtime.name, 'LiteSVM');
  assert.equal(packet.runtime.version, '1.6.3');
  const vm = new LiteSVM(),
    programs = await (elfDirectory ? readCachedPrograms(elfDirectory) : fetchPrograms());
  for (const { elf, source } of programs) {
    const archived = packet.runtime.programs.find((p) => p.programId === source.programId);
    for (const field of ['sha256', 'bytes', 'loader', 'genesisHash', 'deploymentSlot', 'programData'])
      assert.equal(archived?.[field], source[field], 'Program provenance ' + field);
    vm.addProgram(source.programId, elf);
  }
  const payer = new PublicKey(packet.authority),
    mint = new PublicKey(packet.collateralMint);
  const k = keysFor(payer, packet.marketId, mint);
  assert.equal(k.market.toBase58(), packet.marketAddress);
  vm.airdrop(packet.authority, 1000000000n);
  function actualToken(address) {
    const a = vm.getAccount(address.toBase58());
    if (!a.exists) return null;
    assert.equal(a.programAddress, k.token.toBase58());
    assert.equal(a.data.length, 165);
    return Buffer.from(a.data).readBigUInt64LE(64).toString();
  }
  function balances() {
    return {
      collateral: actualToken(k.collateral),
      vault: actualToken(k.vault),
      yes: actualToken(k.userYes),
      no: actualToken(k.userNo)
    };
  }
  function accounts(bank) {
    const keys = [k.market, k.vault, k.yes, k.no];
    assert.deepEqual(
      bank.raw.keys,
      keys.map((pk) => pk.toBase58())
    );
    for (const [index, pk] of keys.entries()) {
      const a = vm.getAccount(pk.toBase58()),
        expected = bank.raw.accounts.value[index];
      assert.ok(a.exists, 'Missing VM account');
      assert.deepEqual(
        {
          owner: a.programAddress,
          executable: a.executable,
          lamports: Number(a.lamports),
          space: Number(a.space),
          data: [Buffer.from(a.data).toString('base64'), 'base64']
        },
        expected,
        'Snapshot differs for ' + pk
      );
    }
  }
  assert.deepEqual(Object.keys(packet.steps).sort(), [...order].sort());
  for (const stage of order) {
    const step = packet.steps[stage],
      wire = Buffer.from(step.wire, 'base64');
    const tx = Transaction.from(wire);
    assert.ok(tx.verifySignatures(), 'Invalid signature at ' + stage);
    assert.equal(bs58.encode(tx.signature), step.signature);
    assert.ok(tx.feePayer.equals(payer));
    const clock = vm.getClock();
    assert.ok(step.slot > Number(clock.slot), 'Slots must advance');
    clock.slot = BigInt(step.slot);
    clock.unixTimestamp = BigInt(step.blockTime);
    vm.setClock(clock);
    vm.expireBlockhash();
    assert.equal(tx.recentBlockhash, vm.latestBlockhash(), 'Local blockhash sequence');
    assert.deepEqual(balances(), step.balances.before, stage + ' initial token positions');
    if (stage === 'resolve') {
      accounts(packet.pre);
      const ix = tx.instructions.find((ix) => ix.programId.toBase58() === packet.instruction.programId);
      assert.ok(ix);
      assert.equal(ix.data.toString('hex'), packet.instruction.dataHex);
      assert.deepEqual(
        ix.keys.map(({ pubkey, isSigner, isWritable }) => ({
          pubkey: pubkey.toBase58(),
          isSigner,
          isWritable
        })),
        packet.instruction.keys.map((key) =>
          key.pubkey === packet.authority ? { ...key, isWritable: true } : key
        ),
        'Signed transaction roles (fee payer is writable in compiled message)'
      );
    }
    const meta = vm.sendTransaction(getTransactionDecoder().decode(wire));
    if (meta instanceof FailedTransactionMetadata)
      throw Error(stage + ' failed in replay: ' + meta.meta().logs().join('\n'));
    assert.equal(bs58.encode(meta.signature()), step.signature);
    assert.equal(Number(meta.computeUnitsConsumed()), step.computeUnits);
    assert.deepEqual(meta.logs(), step.logs, stage + ' runtime logs');
    assert.deepEqual(balances(), step.balances.after, stage + ' resulting token positions');
    if (stage === 'buyNo') accounts(packet.created);
    if (stage === 'resolve') accounts(packet.post);
    if (stage === 'claim') accounts(packet.postClaim);
  }
  const paid = packet.steps.claim.balances,
    side = packet.proposedSide.toLowerCase();
  assert.ok(side === 'yes' || side === 'no');
  assert.equal(BigInt(paid.after.collateral) - BigInt(paid.before.collateral), BigInt(paid.before[side]));
  assert.equal(BigInt(paid.before.vault) - BigInt(paid.after.vault), BigInt(paid.before[side]));
  assert.equal(paid.before[side], packet.payoutRaw);
  assert.equal(paid.after[side], null);
  return {
    scope: packet.scope,
    marketAddress: packet.marketAddress,
    transactions: order.length,
    side: packet.proposedSide,
    payoutRaw: packet.payoutRaw,
    signatures: order.map((stage) => packet.steps[stage].signature),
    pinnedPrograms: programs.map((p) => p.source.sha256)
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const path =
      process.argv[2] ?? fileURLToPath(new URL('../../public/evidence/xci2-lifecycle.json', import.meta.url));
    console.log(
      JSON.stringify(await replayRuntime(JSON.parse(await readFile(path, 'utf8')), process.argv[3]))
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
