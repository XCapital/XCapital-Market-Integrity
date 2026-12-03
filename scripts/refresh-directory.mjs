import {writeFile,rename,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {listRegistry} from '../src/chain.js';
const target=new URL('../src/directory-release.json',import.meta.url);
const temporary=new URL(`../src/.directory-${randomUUID()}.tmp`,import.meta.url);
try {
  const snapshot=await listRegistry(process.env.SOLANA_DEVNET_RPC_URL ? {rpcUrl:process.env.SOLANA_DEVNET_RPC_URL}:{});
  await writeFile(temporary,JSON.stringify(snapshot)+'\n',{flag:'wx'});
  await rename(temporary,target);
  console.log(`Captured ${snapshot.total} distinct markets at finalized slot ${snapshot.slot} (${snapshot.observedAt}).`);
} finally { await rm(temporary,{force:true}); }
