import {PublicKey} from '@solana/web3.js';
import {PROGRAM_ID, TOKEN_PROGRAM} from './chain.js';
import {canonical} from './receipt.js';
import {checkedMessage} from './guard-signed-message.js';

const ASSOCIATED_TOKEN = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const SYSTEM = '11111111111111111111111111111111';
const COMPUTE = 'ComputeBudget111111111111111111111111111111';
const layouts = {
  setup:[SYSTEM,TOKEN_PROGRAM,ASSOCIATED_TOKEN,TOKEN_PROGRAM], create:[PROGRAM_ID,PROGRAM_ID],
  buyYes:[ASSOCIATED_TOKEN,ASSOCIATED_TOKEN,ASSOCIATED_TOKEN,PROGRAM_ID], buyNo:[PROGRAM_ID],resolve:[PROGRAM_ID],claim:[PROGRAM_ID],
};
const stageNames = ['setup','create','buyYes','buyNo','resolve','claim'];
const tags = {create:'2323bdc19b30aacb',deposit:'f5633b199747e9f9',swap:'f8c69e91e17587c8',claim:'a1d7183b0eecf2dd'};
function insist(ok, reason) { if (!ok) throw new Error(reason); }
function hex(bytes) { return Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join(''); }
function uint64(bytes, offset) { return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getBigUint64(offset,true); }
function ata(owner,mint) {
  return PublicKey.findProgramAddressSync([owner,TOKEN_PROGRAM,mint].map(k=>new PublicKey(k).toBytes()), new PublicKey(ASSOCIATED_TOKEN))[0].toBase58();
}
function one(instructions, predicate, name) {
  const found=instructions.filter(predicate);
  insist(found.length===1,'Missing or ambiguous signed '+name+' instruction.');
  return found[0];
}
function matchKeys(instruction,expected) {
  insist(expected.every((key,index)=>key == null || instruction.keys[index]===key),'Signed instruction account identities differ.');
}
function amount(value) {
  if(value===null)return 0n;
  insist(typeof value==='string' && /^(?:0|[1-9]\d{0,19})$/.test(value),'Invalid captured token balance.');
  const n=BigInt(value);insist(n<=18446744073709551615n,'Invalid captured token quantity.');return n;
}
function delta(step,key) { return amount(step.balances.after[key])-amount(step.balances.before[key]); }
function bindClaimedPosition(account, balances) {
  insist(BigInt(account.vaultBalanceRaw)===amount(balances.vault) && BigInt(account.yesSupplyRaw)===amount(balances.yes) &&
    BigInt(account.noSupplyRaw)===amount(balances.no),'Captured position and vault totals differ from the raw account snapshot.');
}

// The featured full cycle is a single-operator local experiment. Every signed action is checked.
// Balance changes and clock/slot ordering below are checks on the archived execution records.
export async function verifyLifecycleStages(p, {pre, post, created, claimed, earlySlot, postSlot, settlementSlot, rule}) {
  insist(p.scope==='local-validator' && p.steps && Object.keys(p.steps).sort().join() === [...stageNames].sort().join(),
    'The local lifecycle requires setup, creation, both trades, resolution and claim.');
  insist(p.marketId===pre.marketId && p.collateralMint===pre.collateralMint && p.payoutCollateral===pre.collateralMint && p.mintDecimals===6,
    'Lifecycle mint or market ID differs from the decoded accounts.');
  const keys={a:pre.authority,m:pre.address,mint:pre.collateralMint,y:pre.yesMint,n:pre.noMint,v:pre.vaultAddress};
  const collateral=ata(keys.a,keys.mint), yes=ata(keys.a,keys.y), no=ata(keys.a,keys.n);
  let prior;const signatures=new Set();const instructions={};
  for(const name of stageNames) {
    const step=p.steps[name];
    insist(Number.isSafeInteger(step?.slot) && step.slot>0 && Number.isSafeInteger(step.blockTime) && step.blockTime>0 &&
      (!prior || (step.slot>prior.slot && step.blockTime>=prior.blockTime)) && !signatures.has(step.signature), 'Missing, repeated or out-of-order lifecycle step.');
    const msg=checkedMessage(step.wire,step.signature);
    insist(msg.staticAccountKeys[0].toBase58()===keys.a,'The lifecycle stage used a different fee payer.');
    const ix=msg.compiledInstructions.map(compiled=>({program:msg.staticAccountKeys[compiled.programIdIndex].toBase58(),
      keys:compiled.accountKeyIndexes.map(i=>msg.staticAccountKeys[i].toBase58()),data:compiled.data}));
    const ops=ix.filter(item=>item.program!==COMPUTE);
    insist(ops.length===layouts[name].length && ops.every((item,i)=>item.program===layouts[name][i]), 'Signed '+name+' action includes an unexpected program or instruction.');
    if(name==='setup') {
      insist(msg.staticAccountKeys.slice(0,msg.header.numRequiredSignatures).some(k=>k.toBase58()===keys.mint), 'Local mint account creation lacks the mint account signature.');
      const createMint=ops[0];
      matchKeys(createMint,[keys.a,keys.mint]);
      insist(createMint.data.length===52 && hex(createMint.data.slice(0,4))==='00000000' && uint64(createMint.data,12)===82n &&
        new PublicKey(createMint.data.slice(20)).toBase58()===TOKEN_PROGRAM,'Signed creation does not allocate the local SPL mint.');
    }
    instructions[name]=ops;
    for(const field of ['collateral','yes','no','vault']) {amount(step.balances?.before?.[field]);amount(step.balances?.after?.[field]);}
    if(prior) insist(canonical(prior.balances.after)===canonical(step.balances.before),'Token balances do not join between captured stages.');
    signatures.add(step.signature);prior=step;
  }
  const {setup,create,buyYes,buyNo,resolve,claim}=p.steps;
  const mintInit=one(instructions.setup,ix=>ix.program===TOKEN_PROGRAM && ix.data[0]===20,'mint setup');
  const mintTo=one(instructions.setup,ix=>ix.program===TOKEN_PROGRAM && ix.data[0]===7,'mint issuance');
  matchKeys(mintInit,[keys.mint]);matchKeys(mintTo,[keys.mint,collateral,keys.a]);
  insist(mintInit.data.length===35 && mintInit.data[1]===6 && new PublicKey(mintInit.data.slice(2,34)).toBase58()===keys.a &&
    mintTo.data.length===9 && uint64(mintTo.data,1)===delta(setup,'collateral'),'Signed issuance and captured local mint balance differ.');
  const initialized=one(instructions.create,ix=>ix.program===PROGRAM_ID && hex(ix.data.slice(0,8))===tags.create,'market initialization');
  const deposited=one(instructions.create,ix=>ix.program===PROGRAM_ID && hex(ix.data.slice(0,8))===tags.deposit,'liquidity deposit');
  matchKeys(initialized,[keys.a,keys.m,keys.mint,keys.y,keys.n,keys.v]);matchKeys(deposited,[keys.a,keys.m,keys.mint,keys.v,collateral]);
  const b=initialized.data;const length=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(24,true);
  insist(b.length===28+length+2 && String(uint64(b,8))===pre.marketId && uint64(b,16)===BigInt(pre.endTs) &&
    new TextDecoder('utf-8',{fatal:true}).decode(b.slice(28,28+length))===rule.name && create.blockTime===pre.startTs &&
    create.blockTime<rule.timestamp,'Signed creation does not bind this market, expiry and prospective rule.');
  insist(deposited.data.length===16 && uint64(deposited.data,8)>0n && uint64(deposited.data,8)===delta(create,'vault') &&
    delta(create,'vault')===-delta(create,'collateral'),'Liquidity delta differs from the signed deposit.');
  for(const [stage,side] of [['buyYes',0],['buyNo',1]]) {
    const step=p.steps[stage];
    const ix=one(instructions[stage],i=>i.program===PROGRAM_ID && hex(i.data.slice(0,8))===tags.swap,'swap');
    matchKeys(ix,[keys.a,keys.m,keys.mint,keys.y,keys.n,keys.v,collateral,yes,no]);
    const input=uint64(ix.data,9), minimum=uint64(ix.data,17), change=delta(step,side===0?'yes':'no');
    insist(ix.data.length===25 && ix.data[8]===side && step.blockTime<pre.endTs && input>0n && -delta(step,'collateral')>0n &&
      -delta(step,'collateral')<=input && delta(step,'vault')>0n && delta(step,'vault')<=-delta(step,'collateral') &&
      change>0n && change>=minimum && delta(step,side===0?'no':'yes')===0n,'Signed purchase or captured token delta differs.');
  }
  insist(buyNo.slot<created.slot && created.slot===earlySlot && created.slot<pre.slot && p.created.bankTime===p.early.bankTime &&
    p.created.bankTime<rule.timestamp && canonical(p.created.raw)===canonical(p.early.raw), 'The prospective creation and early HOLD observations do not join.');
  for (const account of [created,post,claimed]) insist(account.collateralMint===pre.collateralMint && account.startTs===pre.startTs && account.endTs===pre.endTs, 'Lifecycle accounts have incompatible mint or timing.');
  bindClaimedPosition(created,buyNo.balances.after);
  bindClaimedPosition(pre,resolve.balances.before);
  bindClaimedPosition(post,resolve.balances.after);
  insist(resolve.slot===settlementSlot && resolve.blockTime===p.settlement.transaction.blockTime && resolve.wire===p.settlement.transaction.transaction[0] &&
    resolve.signature===p.settlement.signature && canonical(resolve.balances.before)===canonical(resolve.balances.after), 'Signed settlement and lifecycle stage differ.');
  const claimIx=one(instructions.claim,ix=>ix.program===PROGRAM_ID && hex(ix.data.slice(0,8))===tags.claim,'redemption');
  matchKeys(claimIx,[keys.a,keys.m,keys.mint,keys.y,keys.n,keys.v,yes,no,collateral,TOKEN_PROGRAM]);
  const gain=delta(claim,'collateral');const winning=p.proposedSide.toLowerCase();
  insist(claimIx.data.length===16 && claim.slot>postSlot && claimed.slot>=claim.slot && p.postClaim.bankTime>=claim.blockTime &&
    gain>0n && gain===-delta(claim,'vault') && gain===amount(claim.balances.before[winning]) && gain>=uint64(claimIx.data,8) &&
    amount(claim.balances.after[winning])===0n && p.payoutRaw===String(gain),'Claimed payout differs from the signed claim or captured position and vault changes.');
  bindClaimedPosition(claimed,claim.balances.after);
  insist(claimed.winningSide===(winning==='yes'?1:2),'Claim snapshot has a different winning side.');
  return {signedCreation:true,signedClaim:true,createSlot:create.slot,claimSlot:claim.slot,claimRaw:String(gain),tradeCount:2,tradeSlots:[buyYes.slot,buyNo.slot],
    createSignature:create.signature,claimSignature:claim.signature,collateralMint:keys.mint,localMintDecimals:6};
}
