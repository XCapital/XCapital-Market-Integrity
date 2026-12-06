import {PublicKey} from '@solana/web3.js';
import bs58 from 'bs58';
import {COLLATERAL_MINT, DEVNET_GENESIS, PROGRAM_ID, TOKEN_PROGRAM, verifyRawMarket} from './chain.js';
import {verifyGuardProof} from './guard-proof.js';
import {checkedMessage} from './guard-signed-message.js';
import {canonical} from './receipt.js';
import {parseGuardRule} from './settlement-guard.js';

export const PUBLIC_XCI2_SCHEMA = 'xcapital.xci2-public-lifecycle/1';
const stages = ['create','buyYes','buyNo','resolve','claim'];
const associated = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const system = '11111111111111111111111111111111';
const rent = 'SysvarRent111111111111111111111111111111111';
const metadata = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
const dao = '4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph';
const compute = 'ComputeBudget111111111111111111111111111111';
function check(ok, reason) { if (!ok) throw new Error(reason); }
function same(a,b,reason) { check(canonical(a) === canonical(b), reason); }
function positive(n) { return Number.isSafeInteger(n) && n > 0; }
function hex(bytes) { return Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join(''); }
function u64(bytes,offset) { return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getBigUint64(offset,true); }
function pda(program, ...seeds) {
  return PublicKey.findProgramAddressSync(seeds.map(s => typeof s === 'string' ? new PublicKey(s).toBytes() : s),
    new PublicKey(program))[0].toBase58();
}
const label = text => new TextEncoder().encode(text);
const ata = (owner,mint) => pda(associated,owner,TOKEN_PROGRAM,mint);

function stageEvidence(step, authority) {
  check(positive(step?.slot) && positive(step.blockTime) && step.meta?.err === null &&
    Array.isArray(step.transaction) && step.transaction.length === 2 && step.transaction[1] === 'base64', 'Invalid transaction receipt.');
  const msg = checkedMessage(step.transaction[0],step.signature);
  const keys = msg.staticAccountKeys.map(k=>k.toBase58());
  check(msg.version === 'legacy' && keys[0] === authority && msg.header.numRequiredSignatures === 1,
    'The transaction must be signed by the specified authority using the supported legacy layout.');
  check(Array.isArray(step.meta.logMessages) && step.meta.logMessages.includes('Program '+PROGRAM_ID+' success') &&
    Array.isArray(step.meta.preTokenBalances) && Array.isArray(step.meta.postTokenBalances), 'Successful program execution metadata is missing.');
  const operations = msg.compiledInstructions.map((ix,index)=>({index,program:keys[ix.programIdIndex],keys:ix.accountKeyIndexes.map(i=>keys[i]),data:ix.data}));
  const instructions = operations.filter(ix=>ix.program!==compute);
  for (const ix of operations.filter(ix=>ix.program===compute)) {
    check(ix.keys.length === 0 && ((ix.data.length === 5 && ix.data[0] === 2) ||
      (ix.data.length === 9 && ix.data[0] === 3)), 'Unexpected compute-budget instruction.');
  }
  return {step,keys,instructions};
}
function operation(ix,program,keys,tag) {
  check(ix?.program===program && ix.keys.length===keys.length && ix.keys.every((k,i)=>k===keys[i]) &&
    hex(ix.data.slice(0,tag.length/2))===tag, 'Unexpected signed instruction or account identities.');
  return ix.data;
}
function amount(record,side,address,mint,owner,allowMissing=false) {
  const idx=record.keys.indexOf(address);
  check(idx>=0,'Token account is absent from the signed message.');
  const rows=record.step.meta[side].filter(row=>row.accountIndex===idx);
  if (!rows.length && allowMissing) return 0n;
  const row=rows[0];
  check(rows.length===1 && row.mint===mint && row.owner===owner && row.programId===TOKEN_PROGRAM &&
    row.uiTokenAmount?.decimals===6 && typeof row.uiTokenAmount.amount==='string' && /^(?:0|[1-9]\d{0,19})$/.test(row.uiTokenAmount.amount),
    'Unexpected token account owner, mint, precision, quantity or duplicate balance.');
  const n=BigInt(row.uiTokenAmount.amount);
  check(n<=18446744073709551615n,'Invalid SPL token quantity.');
  return n;
}
function balances(record, address, mint, owner, {created=false,closed=false}={}) {
  const before=amount(record,'preTokenBalances',address,mint,owner,created);
  const after=amount(record,'postTokenBalances',address,mint,owner,closed);
  return {before,after,change:after-before};
}
function checkPositionBurn(claim,k,positions,gain) {
  const ix=claim.instructions[0];
  const groups=claim.step.meta.innerInstructions?.filter(g=>g.index===ix.index);
  check(groups?.length===1,'Missing redemption inner instructions.');
  const calls=groups[0].instructions.filter(inner=>claim.keys[inner.programIdIndex]===TOKEN_PROGRAM)
    .map(inner=>({keys:inner.accounts.map(i=>claim.keys[i]),data:bs58.decode(inner.data)}));
  const match=(tag,keys,value)=>calls.some(c=>c.keys.length===keys.length && c.keys.every((key,i)=>key===keys[i]) &&
    c.data[0]===tag && (value===undefined ? c.data.length===1 : c.data.length===9 && u64(c.data,1)===value));
  check(match(3,[k.vault,k.collateral,k.market],gain),'Claim lacks the matching SPL collateral transfer.');
  for (const [userToken,mint,position] of positions) {
    check(match(8,[userToken,mint,k.authority],position) && match(9,[userToken,k.authority,k.authority]) &&
      claim.step.meta.postBalances?.[claim.keys.indexOf(userToken)]===0 &&
      !claim.step.meta.postTokenBalances.some(row=>row.accountIndex===claim.keys.indexOf(userToken)),
      'Claim does not burn the full outcome position and close its token account.');
  }
}
function verifyActions(records, pre, rule, p) {
  const {authority,market,mint}=p;
  const {yesMint:yes,noMint:no,vaultAddress:vault}=pre;
  const collateral=ata(authority,mint),userYes=ata(authority,yes),userNo=ata(authority,no),daoToken=ata(dao,mint);
  const lengths=[2,4,1,1,1];
  for (const [i,kind] of stages.entries()) check(records[kind].instructions.length===lengths[i], 'Unexpected instruction count in '+kind+'.');
  const create=records.create;
  const initialization=operation(create.instructions[0],PROGRAM_ID,[authority,market,mint,yes,no,vault,
    pda(metadata,label('metadata'),metadata,yes),pda(metadata,label('metadata'),metadata,no),metadata,system,TOKEN_PROGRAM,rent],'2323bdc19b30aacb');
  const title=label(rule.name);
  check(initialization.length===30+title.length && String(u64(initialization,8))===pre.marketId &&
    u64(initialization,16)===BigInt(pre.endTs) && new DataView(initialization.buffer,initialization.byteOffset).getUint32(24,true)===title.length &&
    title.every((b,i)=>b===initialization[28+i]) && create.step.blockTime<rule.timestamp,'Signed creation does not bind the future rule, expiry and market.');
  const deposit=operation(create.instructions[1],PROGRAM_ID,[authority,market,mint,vault,collateral,pda(PROGRAM_ID,label('lp'),market,authority),system,TOKEN_PROGRAM],'f5633b199747e9f9');
  const seed=balances(create,vault,mint,market,{created:true});
  check(deposit.length===16 && u64(deposit,8)>0n && seed.before===0n && seed.after===u64(deposit,8) &&
    balances(create,collateral,mint,authority).change===-seed.after,'Signed deposit differs from the collateral transfer.');
  let previousVault=seed.after;
  const bought={};
  for (const [i,kind] of ['buyYes','buyNo'].entries()) {
    const buy=records[kind];
    const accountCreation=[[authority,userYes,authority,yes],[authority,userNo,authority,no],[authority,daoToken,dao,mint]];
    if (i===0) for (const [index,keys] of accountCreation.entries()) {
      check(operation(buy.instructions[index],associated,[...keys,system,TOKEN_PROGRAM],'01').length===1,'Unexpected associated-account instruction.');
    }
    const swap=operation(buy.instructions.at(-1),PROGRAM_ID,[authority,market,mint,yes,no,vault,collateral,userYes,userNo,daoToken,PROGRAM_ID,TOKEN_PROGRAM],'f8c69e91e17587c8');
    const y=balances(buy,userYes,yes,authority,{created:i===0}),n=balances(buy,userNo,no,authority,{created:i===0});
    const [acquired,other]=i===0?[y,n]:[n,y];
    const pay=balances(buy,collateral,mint,authority),pool=balances(buy,vault,mint,market);
    check(swap.length===25 && swap[8]===i && u64(swap,9)>0n && buy.step.blockTime<pre.endTs &&
      acquired.before===0n && acquired.change>0n && acquired.change>=u64(swap,17) && other.change===0n &&
      (i===0 ? other.before===0n : other.before===bought.yes) && pay.change<0n && -pay.change<=u64(swap,9) &&
      pool.before===previousVault && pool.change>0n && pool.change<=-pay.change,'Signed purchase or observed position and collateral deltas differ.');
    bought[i===0?'yes':'no']=acquired.after;
    previousVault=pool.after;
  }
  check(pre.vaultBalanceRaw===String(previousVault),'Pre-sign vault balance differs from the funded market.');
  operation(records.resolve.instructions[0],PROGRAM_ID,[authority,market],p.ready.instruction.dataHex);
  check(records.resolve.instructions[0].data.length===9,'Unexpected resolution instruction length.');
  const claim=records.claim;
  const redeem=operation(claim.instructions[0],PROGRAM_ID,[authority,market,mint,yes,no,vault,userYes,userNo,collateral,TOKEN_PROGRAM],'a1d7183b0eecf2dd');
  const pay=balances(claim,collateral,mint,authority);
  const pool=balances(claim,vault,mint,market);
  const y=balances(claim,userYes,yes,authority,{closed:true}),n=balances(claim,userNo,no,authority,{closed:true});
  const winning=p.expectedSide==='YES'?y.before:n.before;
  check(redeem.length===16 && pay.change>0n && pay.change>=u64(redeem,8) && pay.change===winning &&
    String(pay.change)===p.payoutRaw && pool.change===-pay.change && pool.before===previousVault &&
    y.before===bought.yes && n.before===bought.no && y.after===0n && n.after===0n,'Claim or payout differs from the actual winning position and collateral deltas.');
  checkPositionBurn(claim,{authority,market,vault,collateral},[[userYes,yes,y.before],[userNo,no,n.before]],pay.change);
  return {vaultAfter:pool.after, burnedYes:y.before, burnedNo:n.before};
}

// Offline signatures authenticate the messages. Cluster, inclusion, balances, bank times and
// source origin are provider observations. The CLI can independently re-fetch finalized transactions.
export async function verifyPublicXci2Lifecycle(p) {
  check(p?.schema===PUBLIC_XCI2_SCHEMA && p.cluster==='devnet' && p.genesisHash===DEVNET_GENESIS && p.programId===PROGRAM_ID &&
    p.mint===COLLATERAL_MINT && p.runtime===undefined && (p.scope===undefined || p.scope==='public-devnet'),'Expected a public devnet XCI2 lifecycle.');
  const rule=parseGuardRule(p.ruleName);
  check(rule && p.observationMinuteUTC===rule.minuteUTC && ['YES','NO'].includes(p.expectedSide),'Invalid bound minute or winner.');
  const proof=p.ready?.proof;
  check(proof?.scope==='public-devnet' && proof.authority===p.authority && proof.marketAddress===p.market && proof.ruleName===p.ruleName &&
    proof.proposedSide===p.expectedSide && Array.isArray(p.early?.decision?.observations) && p.early.decision.observations.length===0,'Incomplete or inconsistent Guard observations.');
  const records={},steps=[], seen=new Set();
  check(Object.keys(p.steps??{}).sort().join() === [...stages].sort().join(),'Five signed public stages are required.');
  for (const kind of stages) {
    const step=p.steps[kind];
    records[kind]=stageEvidence(step,p.authority);
    const previous=steps.at(-1);
    check((!previous || (step.slot>previous.slot && step.blockTime>=previous.blockTime)) && !seen.has(step.signature),'Repeated or out-of-order signed stages.');
    seen.add(step.signature);steps.push({kind,signature:step.signature,slot:step.slot,blockTime:step.blockTime});
  }
  await verifyGuardProof({...proof,ready:p.ready,early:p.early,post:p.post,
    settlement:{signature:p.steps.resolve.signature,transaction:p.steps.resolve}});
  check(proof.sources.every(source=>Date.parse(source.providerHttpDate)<=p.steps.resolve.blockTime*1000) &&
    p.steps.resolve.blockTime-proof.pre.bankTime<120,
    'A Coinbase response postdates resolution or the pre-sign bank was already stale.');
  const wrong=p.wrongSide;
  const pre=await verifyRawMarket(proof.pre.raw);
  const wrongMarket=await verifyRawMarket(wrong.raw);
  const post=await verifyRawMarket(p.post.raw),claimed=await verifyRawMarket(p.postClaim.raw);
  const accounts=[wrongMarket,post,claimed];
  check(String(p.marketId)===pre.marketId && accounts.every(a=>a.checks.every(c=>c.ok) && a.address===pre.address && a.authority===pre.authority &&
    a.name===rule.name && a.marketId===pre.marketId && a.startTs===pre.startTs && a.endTs===pre.endTs), 'Market identity, mint, authority or timing changed.');
  const w=wrong.decision;
  check(!wrongMarket.resolved && wrongMarket.vaultBalanceRaw===pre.vaultBalanceRaw && wrongMarket.yesSupplyRaw===pre.yesSupplyRaw &&
    wrongMarket.noSupplyRaw===pre.noSupplyRaw && w?.mode==='live' && w.slot===wrongMarket.slot && w.bankTime===wrong.bankTime && positive(w.bankTime) &&
    w.asOf===new Date(w.bankTime*1000).toISOString() && w.proposedSide===(p.expectedSide==='YES'?'NO':'YES') && w.expectedSide===p.expectedSide &&
    w.instruction===null && w.decision==='HOLD' && w.code==='SIDE_MISMATCH' && w.authority===p.authority && w.marketAddress===p.market,
    'Wrong-side HOLD differs from the archived evidence.');
  same(w.rule,rule,'Wrong-side proposal used another rule.');
  same(w.observations,p.ready.observations,'Wrong-side proposal used different close evidence.');
  const early=p.early,earlySlot=early.raw.accounts.context.slot;
  check(p.steps.create.slot<=earlySlot && p.steps.create.blockTime<=early.bankTime && early.bankTime<rule.timestamp && earlySlot<wrongMarket.slot && early.bankTime<wrong.bankTime &&
    wrong.bankTime>=rule.timestamp+60 && wrong.bankTime<=proof.pre.bankTime && wrongMarket.slot<=pre.slot &&
    p.steps.buyNo.slot<=wrongMarket.slot && p.steps.buyNo.blockTime<=wrong.bankTime &&
    post.slot<p.steps.claim.slot && p.post.bankTime<=p.steps.claim.blockTime && claimed.slot>=p.steps.claim.slot &&
    positive(p.postClaim.bankTime) && p.postClaim.bankTime>=p.steps.claim.blockTime,'Public bank observations do not join the signed lifecycle chronology.');
  const balances=verifyActions(records,pre,rule,p);
  check(claimed.resolved && claimed.winningSide===post.winningSide && pre.vaultBalanceRaw===post.vaultBalanceRaw &&
    pre.yesSupplyRaw===post.yesSupplyRaw && pre.noSupplyRaw===post.noSupplyRaw && BigInt(claimed.vaultBalanceRaw)===balances.vaultAfter &&
    BigInt(post.yesSupplyRaw)-BigInt(claimed.yesSupplyRaw)===balances.burnedYes &&
    BigInt(post.noSupplyRaw)-BigInt(claimed.noSupplyRaw)===balances.burnedNo,'Claim does not match the final vault, outcome mints or market winner.');
  return {mode:'captured',cluster:'devnet',authority:p.authority,market:p.market,ruleName:p.ruleName,observationMinuteUTC:rule.minuteUTC,
    expectedSide:p.expectedSide,payoutRaw:p.payoutRaw,steps,decision:'READY'};
}
