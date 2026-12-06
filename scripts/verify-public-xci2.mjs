import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {DEVNET_GENESIS, RPC_URL} from '../src/chain.js';
import {canonical} from '../src/receipt.js';
import {retryDelay} from '../src/retry-after.js';
import {verifyPublicXci2Lifecycle} from '../src/public-xci2-proof.js';

export async function readPublicXci2Rpc(method,params,{fetchImpl=fetch,wait=pause}={}) {
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method,params});
  for (let attempt=0;;attempt++) {
    const response=await fetchImpl(RPC_URL,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      body,signal:AbortSignal.timeout(20000)});
    if (response.status===429 && attempt<3) {
      const delay=retryDelay(response.headers.get('Retry-After')) ?? 2000 * 2**attempt;
      await response.body?.cancel();
      if (delay>60000) throw new Error('Public devnet RPC rate limit requires a later retry.');
      await wait(delay);
      continue;
    }
    if (!response.ok) throw new Error('Public devnet RPC failed: '+response.status);
    const result=await response.json();
    if (result.id!==1 || result.jsonrpc!=='2.0' || result.error || result.result==null) throw new Error(method+' unavailable on public devnet.');
    return result.result;
  }
}

export async function refetchPublicXci2Lifecycle(packet, request=readPublicXci2Rpc) {
  const checked=await verifyPublicXci2Lifecycle(packet);
  if (await request('getGenesisHash',[])!==DEVNET_GENESIS) throw new Error('Unexpected public devnet genesis.');
  for (const {kind,signature} of checked.steps) {
    const saved=packet.steps[kind];
    const current=await request('getTransaction',[signature,{commitment:'finalized',encoding:'base64',maxSupportedTransactionVersion:0}]);
    for (const field of ['slot','blockTime','transaction']) {
      if (canonical(current?.[field])!==canonical(saved[field])) throw new Error(kind+' finalized '+field+' differs from the capture.');
    }
    for (const field of ['err','preTokenBalances','postTokenBalances','innerInstructions','preBalances','postBalances','logMessages']) {
      if (canonical(current.meta?.[field])!==canonical(saved.meta[field])) throw new Error(kind+' finalized '+field+' differs from the capture.');
    }
  }
  for (const bank of [packet.early,packet.wrongSide,packet.ready.proof.pre,packet.post,packet.postClaim]) {
    const blockTime=await request('getBlockTime',[bank.raw.accounts.context.slot]);
    if (blockTime!==bank.bankTime) throw new Error('Public bank time differs from the capture.');
  }
  return {...checked,mode:'live',source:RPC_URL,
    scopeNote:'Finalized signed transactions, token balances, instructions and snapshot bank times matched public devnet. Historical account bytes and original Coinbase responses were replayed from the capture.'};
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args=process.argv.slice(2);
    const paths=args.filter(arg=>!arg.startsWith('--'));
    if (paths.length!==1 || args.some(arg=>arg.startsWith('--') && arg!=='--live')) {
      throw new Error('Usage: node scripts/verify-public-xci2.mjs PACKET.json [--live]');
    }
    const p=JSON.parse(await readFile(paths[0],'utf8'));
    const output=args.includes('--live') ? await refetchPublicXci2Lifecycle(p) : await verifyPublicXci2Lifecycle(p);
    console.log(JSON.stringify(output,null,2));
  } catch (error) {
    console.error(error.message);process.exitCode=1;
  }
}
