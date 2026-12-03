import {parseRule} from './rules.js';
import {parseCoinbaseRule} from './coinbase.js';

export function directoryView(index,mode,featuredAddress) {
  const time=Date.parse(index.observedAt);
  const markets=index.markets.map(m=>({...m,
    status:m.resolved?'Resolved':m.endTs*1000<=time?'Awaiting resolution':'Open',
    bound:Boolean(parseRule(m.name)),reference:Boolean(parseCoinbaseRule(m.name)),
  }));
  const primary=markets.find(m=>m.address===featuredAddress) ?? markets[0];
  return {mode,scope:'full',programId:index.programId,genesisHash:index.genesisHash,commitment:'finalized',
    observedAt:index.observedAt,slot:index.slot,total:markets.length,markets,featuredAddress:primary?.address??null};
}
