import {parseGuardRule} from './settlement-guard.js';
import {parseRule} from './rules.js';
import {parseCoinbaseRule} from './coinbase.js';

export function directoryView(index,mode,featuredAddress) {
  const time=Date.parse(index.observedAt);
  const markets=index.markets.map(m=>({...m,
    status:m.resolved?'Resolved':m.endTs*1000<=time?'Awaiting resolution':'Open',
    bound:Boolean(parseRule(m.name) || parseGuardRule(m.name)),reference:Boolean(parseCoinbaseRule(m.name)),
  }));
  const supportedTotal=markets.filter(m=>m.bound || m.reference).length;
  const primary=markets.find(m=>m.address===featuredAddress) ?? markets[0];
  return {mode,scope:'full',programId:index.programId,genesisHash:index.genesisHash,commitment:'finalized',
    observedAt:index.observedAt,slot:index.slot,total:markets.length,supportedTotal,markets,featuredAddress:primary?.address??null};
}

// The origin's two-minute freshness limit also applies during provider outages.
export const DIRECTORY_MAX_AGE_MS=120000;
export function recentDirectory(directory,now=Date.now()) {
  const age=now-Date.parse(directory?.observedAt);
  if(directory?.mode!=='live' || directory.scope!=='full' || directory.commitment!=='finalized' ||
    !Number.isFinite(age) || age<0 || age>=DIRECTORY_MAX_AGE_MS)return null;
  return {...directory,refreshDeferred:true,warning:'RPC refresh deferred. Showing the most recent complete live read, within the two-minute freshness limit.'};
}
