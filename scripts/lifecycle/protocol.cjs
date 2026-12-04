// The five instruction layouts below are pinned to the pm-AMM IDL linked in the README.
const {createHash}=require('node:crypto');
const {PublicKey,TransactionInstruction,SystemProgram,SYSVAR_RENT_PUBKEY}=require('@solana/web3.js');
const PROGRAM=new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
const MINT=new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ');
const TOKEN=new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ASSOCIATED=new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const META=new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const DAO=new PublicKey('4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph');
const RULE='XCI1:BTC:840000:TXS>3000';
const layouts={
  initialize_market:'authority* market+ mint yes+ no+ vault+ yesMeta+ noMeta+ meta system token rent',
  deposit_liquidity:'authority* market+ mint vault+ collateral+ lp+ system token',
  swap:'authority* market+ mint yes+ no+ vault+ collateral+ userYes+ userNo+ dao+ creator token',
  resolve_market:'authority! market+',
  claim_winnings:'authority* market mint yes+ no+ vault+ userYes+ userNo+ collateral+ token',
};
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const disc=name=>createHash('sha256').update('global:'+name).digest().subarray(0,8);
const pda=(program,...seeds)=>PublicKey.findProgramAddressSync(seeds.map(s=>s instanceof PublicKey?s.toBuffer():Buffer.from(s)),program)[0];
const ata=(owner,mint)=>pda(ASSOCIATED,owner,TOKEN,mint);
function marketKeys(authority,id){
  const market=pda(PROGRAM,'market',u64(id));
  const yes=pda(PROGRAM,'yes_mint',market),no=pda(PROGRAM,'no_mint',market);
  return {authority,market,yes,no,creator:PROGRAM,mint:MINT,meta:META,token:TOKEN,system:SystemProgram.programId,rent:SYSVAR_RENT_PUBKEY,
    vault:pda(PROGRAM,'vault',market),lp:pda(PROGRAM,'lp',market,authority),
    yesMeta:pda(META,'metadata',META,yes),noMeta:pda(META,'metadata',META,no),
    userYes:ata(authority,yes),userNo:ata(authority,no),collateral:ata(authority,MINT),dao:ata(DAO,MINT)};
}
function programIx(name,accounts,payload){
  const keys=layouts[name].split(' ').map(item=>{
    const key=item.replace(/[+!*]$/,'');return {pubkey:accounts[key],isWritable:/[+*]$/.test(item),isSigner:/[!*]$/.test(item)};
  });
  return new TransactionInstruction({programId:PROGRAM,keys,data:Buffer.concat([disc(name),...payload])});
}
function initialize(a,id,end){
  const title=Buffer.from(RULE);const length=Buffer.alloc(4);length.writeUInt32LE(title.length);
  const price=Buffer.alloc(2);price.writeUInt16LE(5000);
  return [programIx('initialize_market',a,[u64(id),u64(end),length,title,price]),programIx('deposit_liquidity',a,[u64(50000000)])];
}
function ensureAta(payer,owner,mint){
  const keys=[payer,ata(owner,mint),owner,mint,SystemProgram.programId,TOKEN].map((pubkey,i)=>({pubkey,isSigner:i===0,isWritable:i<2}));
  return new TransactionInstruction({programId:ASSOCIATED,keys,data:Buffer.from([1])});
}
function buy(a){
  // A 5 mUSDC purchase requires at least 7.5 YES tokens from the seeded 50/50 pool.
  return [ensureAta(a.authority,a.authority,a.yes),ensureAta(a.authority,a.authority,a.no),ensureAta(a.authority,DAO,MINT),
    programIx('swap',a,[Buffer.from([0]),u64(5000000),u64(7500000)])];
}
const resolveYes=a=>programIx('resolve_market',a,[Buffer.from([0])]);
const claim=a=>programIx('claim_winnings',a,[u64(1)]);
module.exports={PROGRAM,MINT,RULE,DAO,ata,marketKeys,initialize,buy,resolveYes,claim,disc};
