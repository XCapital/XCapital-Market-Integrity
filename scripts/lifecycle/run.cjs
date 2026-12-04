const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
const bs58=require('bs58');
const {Keypair,PublicKey,Connection,Transaction,ComputeBudgetProgram}=require('@solana/web3.js');
const {PROGRAM:PROTOCOL,MINT,RULE,ata,marketKeys,initialize,buy,resolveYes,claim}=require('./protocol.cjs');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const output=(file,data)=>{fs.writeFileSync(file+'.new',JSON.stringify(data,null,2)+'\n',{mode:0o600});fs.renameSync(file+'.new',file);};

async function run(){
  const {DEVNET_GENESIS,RPC_URL,readMarket}=await import('../../src/chain.js');
  const {auditMarketRule}=await import('../../src/rules.js');
  const {auditAccount}=await import('../../src/audit.js');
  const {verifyReceipt}=await import('../verify.mjs');
  const [command,payerFile,folder]=process.argv.slice(2);
  if(!['check','run'].includes(command)||!payerFile||!folder) throw Error('Usage: run.cjs check|run /path/to/devnet-wallet.json /path/to/run-directory');
  const payer=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(payerFile))));
  const authority=payer.publicKey;
  const conn=new Connection(RPC_URL,{commitment:'finalized',fetch:globalThis.fetch});
  const cluster=async()=>{if(await conn.getGenesisHash()!==DEVNET_GENESIS)throw Error('Devnet genesis verification failed.');};
  await cluster();
  const collateral=ata(authority,MINT);
  const [balance,collateralAccount,program]=await Promise.all([conn.getBalanceAndContext(authority),conn.getParsedAccountInfo(collateral),conn.getAccountInfo(PROTOCOL)]);
  if(!program?.executable)throw Error('Expected executable pm-AMM program on devnet.');
  const rawBalance=collateralAccount.value?.data?.parsed?.info?.tokenAmount?.amount || '0';
  console.log(JSON.stringify({cluster:'devnet',authority:authority.toBase58(),slot:balance.context.slot,lamports:balance.value,collateralMint:MINT.toBase58(),mUSDCraw:rawBalance}));
  if(command==='check')return;
  const dir=path.resolve(folder);fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,'journal.json'),lock=path.join(dir,'run.lock');
  const fd=fs.openSync(lock,'wx',0o600);fs.writeFileSync(fd,String(process.pid));fs.closeSync(fd);
  try{
    const j=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{schema:1,authority:authority.toBase58(),genesis:DEVNET_GENESIS,name:RULE,marketId:randomInt(2**46),steps:{}};
    if(j.authority!==authority.toBase58()||j.genesis!==DEVNET_GENESIS||j.name!==RULE)throw Error('Journal does not match the signer, cluster or rule.');
    const keys=marketKeys(authority,j.marketId),market=keys.market;j.market=market.toBase58();output(file,j);
    let stage;
    async function settle(entry){
      const tx=Transaction.from(Buffer.from(entry.bytes,'base64'));
      if(!tx.verifySignatures()||!tx.feePayer.equals(authority)||bs58.encode(tx.signature)!==entry.signature)throw Error('Signed journal entry mismatch.');
      let sent=false;
      for(let i=0;i<70;i++){
        const s=(await conn.getSignatureStatuses([entry.signature],{searchTransactionHistory:true})).value[0];
        if(s?.err)throw Error(stage+' failed on-chain: '+JSON.stringify(s.err));
        if(s?.confirmationStatus==='finalized'){entry.slot=s.slot;output(file,j);return entry.signature;}
        if(!s && !sent){
          if(await conn.getBlockHeight('finalized')>entry.lastValidBlockHeight)throw Error('Signed transaction expired without a confirmed receipt. Inspect the signature before resetting the stage.');
          await cluster();
          const sig=await conn.sendRawTransaction(Buffer.from(entry.bytes,'base64'),{skipPreflight:false,preflightCommitment:'confirmed',maxRetries:3});
          if(sig!==entry.signature)throw Error('Unexpected transaction signature.');sent=true;
        }
        await pause(1800);
      }
      throw Error('Finalization pending; rerun with the same journal.');
    }
    async function send(ixs){
      const tx=new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),...ixs);
      if(!stage||j.steps[stage])throw Error('Unexpected additional transaction.');
      await cluster();
      const {blockhash,lastValidBlockHeight}=await conn.getLatestBlockhash('confirmed');
      tx.feePayer=authority;tx.recentBlockhash=blockhash;tx.sign(payer);
      j.steps[stage]={bytes:tx.serialize().toString('base64'),signature:bs58.encode(tx.signature),lastValidBlockHeight};
      output(file,j);return settle(j.steps[stage]);
    };
    async function step(name,create){
      stage=name;
      const entry=j.steps[name];
      if(entry && !entry.slot && await conn.getBlockHeight('finalized')>entry.lastValidBlockHeight) {
        const observed=(await conn.getSignatureStatuses([entry.signature],{searchTransactionHistory:true})).value[0];
        if(!observed) {
          if(await conn.getTransaction(entry.signature,{commitment:'finalized',maxSupportedTransactionVersion:0}))throw Error('History and signature status disagree.');
          if(name==='create' && await conn.getAccountInfo(market))throw Error('Market already exists; recover its receipt before continuing.');
          if(name!=='create')throw Error('Inspect the expired transaction and balances before retrying this stage.');
          (j.expired??=[]).push({name,signature:entry.signature,lastValidBlockHeight:entry.lastValidBlockHeight});
          delete j.steps[name];output(file,j);
        }
      }
      if(j.steps[name])await settle(j.steps[name]);else await create();
      console.log(name,j.steps[name].signature,'finalized at',j.steps[name].slot);
    }
    if(!j.steps.create && (balance.value<20000000||BigInt(rawBalance)<55000000n))throw Error('Initial funding required: at least 0.02 devnet SOL and 55 faucet mUSDC.');
    const rule=async()=>{const r=await auditMarketRule({name:RULE,resolved:false,winningSide:0});if(r.expected!=='YES'||r.sources.length!==2||r.sources.some(s=>s.error||s.txCount!==3050))throw Error('Independent Bitcoin evidence is unavailable or changed.');return r;};
    await rule();
    await step('create',async()=>{
      const slot=await conn.getSlot('finalized');const now=await conn.getBlockTime(slot);
      if(!Number.isSafeInteger(now))throw Error('Missing Solana block time.');
      await send(initialize(keys,j.marketId,now+360));
    });
    async function account(){const m=await readMarket(market.toBase58());if(m.authority!==j.authority||m.collateralMint!==MINT.toBase58()||m.name!==RULE||m.checks.some(c=>!c.ok))throw Error('Market identity or custody check failed.');return m;}
    await step('trade',async()=>{
      const m=await account();const now=await conn.getBlockTime(await conn.getSlot('finalized'));
      if(!Number.isSafeInteger(now)||now>=m.endTs)throw Error('Trading window elapsed without a purchase.');
      await send(buy(keys));
    });
    await step('resolve',async()=>{
      const m=await account();
      while(true){const t=await conn.getBlockTime(await conn.getSlot('finalized'));if(Number.isSafeInteger(t)&&t>=m.endTs)break;await pause(10000);}
      const evidence=await rule();output(path.join(dir,'resolution-evidence.json'),evidence);
      await send([resolveYes(keys)]);
    });
    await step('claim',async()=>{
      const m=await account();if(!m.resolved||m.winningSide!==1)throw Error('Expected a finalized YES resolution.');
      await send([claim(keys)]);
    });
    const report=await auditAccount(await readMarket(market.toBase58()));await verifyReceipt(report);
    if(report.expected!=='YES'||report.actual!=='YES')throw Error('Final report does not verify the YES outcome.');
    output(path.join(dir,'audit.json'),report);
    const {verifyLifecycle}=await import('./verify.mjs');
    const proof=await verifyLifecycle({authority:j.authority,market:j.market,marketId:j.marketId,name:j.name,steps:Object.fromEntries(Object.entries(j.steps).map(([k,v])=>[k,v.signature]))},JSON.parse(fs.readFileSync(path.join(dir,'resolution-evidence.json'))));
    output(path.join(dir,'verified-lifecycle.json'),proof);
    console.log('Verified claim:',proof.claimRaw,'raw mUSDC.');
  }finally{fs.unlinkSync(lock);}
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1;});
