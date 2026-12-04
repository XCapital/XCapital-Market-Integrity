import {DEVNET_GENESIS,PROGRAM_ID,listRegistry} from './chain.js';
import {directoryView} from './directory-view.js';

function complete(directory) {
  return directory?.scope==='full' && directory.programId===PROGRAM_ID && directory.genesisHash===DEVNET_GENESIS
    && directory.commitment==='finalized' && Number.isSafeInteger(directory.slot) && directory.slot>0
    && Number.isFinite(Date.parse(directory.observedAt)) && Array.isArray(directory.markets)
    && directory.total===directory.markets.length && new Set(directory.markets.map(m=>m.address)).size===directory.total;
}

// A visitor can read the same finalized bank from the official RPC when the
// serving region has exhausted its public RPC allowance. No wallet is involved.
export async function workbenchDirectory(getDirectory,{signal,fetchImpl=globalThis.fetch,onCapture}={}) {
  let captured;
  try {
    const directory=await getDirectory();
    if(complete(directory)) {
      if(directory.mode==='live') return {...directory,transport:'server'};
      if(directory.mode==='captured') captured=directory;
    }
  } catch(error) { if(signal?.aborted) throw error; }
  signal?.throwIfAborted();
  if(captured) onCapture?.(captured);
  const timeout=AbortSignal.timeout(15000);
  try {
    const index=await listRegistry({fetchImpl,signal:signal?AbortSignal.any([signal,timeout]):timeout});
    return {...directoryView(index,'live',captured?.featuredAddress),transport:'browser-rpc'};
  } catch(error) {
    if(signal?.aborted || !captured) throw error;
    return {...captured,warning:'Both live registry reads are unavailable. Showing the complete directory from the displayed slot.'};
  }
}

export {workbenchAudit} from './workbench-audit.js';
