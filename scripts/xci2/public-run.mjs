import assert from 'node:assert/strict';
import {randomInt,randomUUID} from 'node:crypto';
import {mkdir,open,readFile,realpath,rename,unlink} from 'node:fs/promises';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {Keypair} from '@solana/web3.js';
import {COLLATERAL_MINT,DEVNET_GENESIS,PROGRAM_ID} from '../../src/chain.js';
import {parseGuardRule} from '../../src/settlement-guard.js';
import protocol from '../lifecycle/protocol.cjs';
import {refetchPublicXci2Lifecycle} from '../verify-public-xci2.mjs';
import {claimWinnings,createMarket,keysFor,tradeSide} from './instructions.mjs';
import {approvedInstruction,observedDecision,pause,preflight,recordStep,rpc,snapshot} from './public-transport.mjs';

const usage = 'public-run.mjs check AUTHORITY_PUBLIC_KEY | run DEVNET_KEYPAIR PRIVATE_RUN_DIRECTORY EXACT_XCI2_RULE';
const repository = fileURLToPath(new URL('../..',import.meta.url));
const canonicalStages = ['create','buyYes','buyNo','resolve','claim'];
const isInside = (parent,path) => {const rel=relative(parent,path);return rel==='' || (rel!=='..' && !rel.startsWith('..'+sep) && !rel.startsWith(sep));};

async function atomicJson(path, packet) {
  const tmp = `${path}.${randomUUID()}.tmp`;
  const file = await open(tmp,'wx',0o600);
  try { await file.writeFile(JSON.stringify(packet,null,2)+'\n'); await file.sync(); } finally { await file.close(); }
  await rename(tmp,path);
  const dir = await open(dirname(path),'r');
  try { await dir.sync(); } finally { await dir.close(); }
}
async function existingJournal(file) {
  try { return JSON.parse(await readFile(file,'utf8')); }
  catch(error) { if (error.code === 'ENOENT') return null; throw error; }
}
export function claimAmount(record, authority) {
  const matching = rows => rows.filter(row => row.owner === authority && row.mint === COLLATERAL_MINT && row.uiTokenAmount.decimals === 6);
  const before = matching(record.meta.preTokenBalances), after = matching(record.meta.postTokenBalances);
  assert.ok(before.length === 1 && after.length === 1 && before[0].accountIndex === after[0].accountIndex, 'Expected one captured operator mock-collateral account');
  const delta = BigInt(after[0].uiTokenAmount.amount) - BigInt(before[0].uiTokenAmount.amount);
  assert.ok(delta > 0n,'Claim did not credit the mock collateral');
  return String(delta);
}
export function publicPacket(journal) {
  const {authority,market,marketId,ruleName,early,wrongSide,ready,post,postClaim,steps} = journal;
  assert.ok(canonicalStages.every(name=>steps[name]) && ready?.expectedSide && early && wrongSide && post && postClaim);
  return {schema:'xcapital.xci2-public-lifecycle/1',cluster:'devnet',genesisHash:DEVNET_GENESIS,programId:PROGRAM_ID,mint:COLLATERAL_MINT,
    authority,market,marketId:String(marketId),ruleName,observationMinuteUTC:parseGuardRule(ruleName).minuteUTC,
    expectedSide:ready.expectedSide,early,wrongSide,ready,post,postClaim,steps,payoutRaw:claimAmount(steps.claim,authority)};
}
export async function captureProposals(input, observe = observedDecision) {
  for (let attempt=0;attempt<24;attempt++) {
    const yes = await observe({...input,proposedSide:'YES'});
    let wrong;
    if (yes.decision.code === 'SIDE_MISMATCH') wrong=yes;
    if (yes.decision.code === 'READY') wrong=await observe({...input,proposedSide:'NO'});
    if (wrong?.raw && wrong.decision.code === 'SIDE_MISMATCH' && wrong.decision.instruction === null) {
      const correct = await observe({...input,proposedSide:wrong.decision.expectedSide});
      if (correct.decision.code === 'READY' && correct.decision.slot >= wrong.decision.slot &&
          correct.decision.expectedSide === wrong.decision.expectedSide && correct.decision.rule?.name === wrong.decision.rule?.name &&
          JSON.stringify(correct.decision.observations) === JSON.stringify(wrong.decision.observations))
        return {wrongSide:wrong,ready:correct.decision};
    }
    if (!['WINDOW_OPEN','ACCOUNT_STALE','ACCOUNT_UNAVAILABLE','EVIDENCE_INVALID','SOURCE_CONFLICT','SIDE_MISMATCH','READY'].includes(yes.decision.code))
      throw Error('Guard held: '+yes.decision.code);
    await pause(5000);
  }
  throw Error('No matching fresh pair of Guard decisions; resume the same journal once observations are available.');
}
async function collectMarket(keyfile,dir,ruleName) {
  const rule = parseGuardRule(ruleName);
  if (!rule) throw Error('Invalid exact XCI2 rule');
  const keypath = await realpath(keyfile);
  const root = await realpath(repository);
  if (isInside(root,keypath) || isInside(root,resolve(dir))) throw Error('Keep the devnet keypair and run directory outside the source checkout.');
  await mkdir(dir,{recursive:true,mode:0o700});
  const path = await realpath(dir);
  if (isInside(root,path)) throw Error('Private run directory resolves inside the checkout');
  const lock=join(path,'run.lock'), lockFd=await open(lock,'wx',0o600);
  try {
    await lockFd.writeFile(String(process.pid));
    const payer=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(keypath,'utf8'))));
    const authority=payer.publicKey.toBase58();
    const file=join(path,'journal.json');
    let journal=await existingJournal(file);
    const funding=await preflight(authority);
    if (!journal?.signed?.create) {
      assert.ok(funding.ready,'Initial funding requires 0.05 devnet SOL and 60 official mock mUSDC');
      const bankTime=await rpc('getBlockTime',[funding.slot]);
      assert.ok(Number.isSafeInteger(bankTime) && rule.timestamp-Math.max(bankTime,Math.floor(Date.now()/1000)) >= 120,
        'Choose a future observation minute allowing creation and purchases to finalize before the minute');
    }
    if (!journal) {
      const marketId=randomInt(2**46);
      journal={version:1,authority,genesisHash:DEVNET_GENESIS,marketId,market:keysFor(payer.publicKey,marketId,protocol.MINT).market.toBase58(),ruleName,signed:{},steps:{}};
    }
    const keys=keysFor(payer.publicKey,journal.marketId,protocol.MINT);
    assert.ok(journal.version===1 && journal.genesisHash===DEVNET_GENESIS && journal.market===keys.market.toBase58() && journal.authority===authority && journal.ruleName===ruleName,'Signer, rule or cluster differs from this journal');
    const save=()=>atomicJson(file,journal);
    await save();
    const stage=(name,instructions)=>recordStep({name,instructions,journal,save,payer});
    // The finalized public initialization is the prospective commitment to the exact rule.
    await stage('create',createMarket(keys,journal.marketId,rule.timestamp,ruleName));
    assert.ok(journal.steps.create.blockTime<rule.timestamp,'Creation missed the prospective minute');
    const input={marketAddress:journal.market,authority,expectedName:ruleName};
    if (!journal.early) {
      const early=await observedDecision({...input,proposedSide:'YES'});
      assert.ok(early.raw && early.decision.code==='WINDOW_OPEN' && early.decision.instruction===null && early.bankTime<rule.timestamp && early.decision.slot>=journal.steps.create.slot,'An early finalized HOLD must be captured before the named minute');
      journal.early=early;
      await save();
    }
    for (const [name,side] of [['buyYes','YES'],['buyNo','NO']]) {
      if (!journal.signed[name] && Date.now() >= rule.timestamp*1000) throw Error('Trading window elapsed; retain the partial record');
      await stage(name,tradeSide(keys,side,side==='YES'));
      assert.ok(journal.steps[name].blockTime<rule.timestamp,'Trade missed the precommitted window');
    }
    if (!journal.signed.resolve) {
      while (Date.now()<(rule.timestamp+60)*1000) await pause(Math.min(10000,(rule.timestamp+60)*1000-Date.now()));
      Object.assign(journal,await captureProposals(input));
      await save();
    }
    if (!journal.signed.resolve) {
      // Chain block time can lag the venue's HTTP clock. Record a bank after both
      // response timestamps before signing, while the actual Guard approval is fresh.
      const venueTime=Math.max(...journal.ready.proof.sources.map(source=>Date.parse(source.providerHttpDate)));
      assert.ok(Number.isFinite(venueTime),'Missing venue response timestamp');
      while (true) {
        const at=await rpc('getBlockTime',[await rpc('getSlot',[{commitment:'finalized'}])]);
        if (Number.isSafeInteger(at) && at*1000>=venueTime) break;
        if (Date.now()-journal.ready.bankTime*1000>=100000) throw Error('Bank has not reached source response time; resume to obtain fresh approval.');
        await pause(1800);
      }
    }
    const ix=approvedInstruction(journal.ready,authority,journal.market,ruleName);
    await stage('resolve',[ix]);
    if (!journal.post) {
      const after=await snapshot(journal.market);
      assert.ok(after.raw.accounts.context.slot>=journal.steps.resolve.slot,'Resolution snapshot predates execution');
      journal.post=after;
      await save();
    }
    await stage('claim',[claimWinnings(keys)]);
    if (!journal.postClaim) {
      const after=await snapshot(journal.market);
      assert.ok(after.raw.accounts.context.slot>=journal.steps.claim.slot,'Claim snapshot predates execution');
      journal.postClaim=after;
      await save();
    }
    const destination=join(path,'xci2-public-lifecycle.json');
    const packet=publicPacket(journal);
    await atomicJson(destination,packet);
    console.log(`Captured public devnet packet: ${destination}`);
    const verified=await refetchPublicXci2Lifecycle(packet);
    console.log(`Finalized public devnet lifecycle verified: ${verified.expectedSide}, ${verified.payoutRaw} raw mock mUSDC.`);
  } finally { await lockFd.close(); await unlink(lock); }
}
async function main(args) {
  const [command,...params]=args;
  if (command==='check' && params.length===1) {
    const result=await preflight(params[0]);
    console.log(JSON.stringify(result,null,2));
    if (!result.ready) process.exitCode=2;
  } else if (command==='run' && params.length===3) await collectMarket(...params);
  else throw Error('Usage: '+usage);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
