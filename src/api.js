import {listMarkets, readMarket} from './chain.js';
import {auditAccount, marketSummary} from './audit.js';
import {auditMarketRule, parseRule} from './rules.js';

const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

// A fresh or in-flight read is shared in one isolate. Failed reads are evicted.
function memoize(cache, key, ageMs, load) {
  const now=Date.now();
  const entry=cache.get(key);
  if(entry && now < entry.until) return entry.value;
  if(cache.size >= 100) cache.delete(cache.keys().next().value);
  const next={until:now+ageMs,value:Promise.resolve().then(load)};
  cache.set(key,next);
  return next.value.catch(error=>{ if(cache.get(key)===next) cache.delete(key); throw error; });
}

export function createApi({captures = {}, queue = listMarkets, read = readMarket, fetchImpl = globalThis.fetch, rpcUrl} = {}) {
  const cache = new Map();
  const capturedMarkets = Object.values(captures).filter(r=>r?.market?.address && r.mode==='captured');
  const highlights = capturedMarkets.filter(r=>r.market.bound || r.market.reference)
    .sort((a,b)=>Number(b.verdict.status==='corroborated')-Number(a.verdict.status==='corroborated'));
  const featured = highlights[0] ?? capturedMarkets[0];
  const registeredAt = () => new Date().toISOString();
  const rpcOptions = () => ({fetchImpl, ...(rpcUrl ? {rpcUrl}:{}),signal:AbortSignal.timeout(18000)});
  return async request => {
    const url = new URL(request.url);
    if(request.method!=='GET') return json({error:'Use GET for this read-only API.'},405);
    if(url.pathname==='/api/rule') {
      const name=url.searchParams.get('name') ?? '';
      if(!parseRule(name)) return json({error:'Enter an exact XCI1 Bitcoin block transaction-count rule.'},400);
      try {
        return json(await memoize(cache,`r:${name}`,15000,()=>auditMarketRule({name,resolved:false,winningSide:0},{fetchImpl})));
      } catch { return json({error:'The Bitcoin evidence request could not be completed.'},503); }
    }
    if(url.pathname==='/api/markets') {
      try {
        const live=await memoize(cache,'queue',30000,async()=>{
          const result=await queue({...rpcOptions(),limit:100});
          const observedAt=registeredAt();
          const markets=result.markets.map(m=>marketSummary(m,Date.parse(observedAt)));
          const pinned=await Promise.all(highlights.filter(r=>!markets.some(m=>m.address===r.market.address)).map(async r=>{
            try {return marketSummary(await read(r.market.address,rpcOptions()),Date.parse(observedAt));}
            catch {return null;}
          }));
          markets.unshift(...pinned.filter(Boolean));
          const first=markets.find(m=>m.address===featured?.market.address) ?? markets.find(m=>m.bound || m.reference) ?? markets[0];
          return {mode:'live',observedAt,total:result.total,slot:result.slot,markets,featuredAddress:first?.address ?? null};
        });
        return json(live);
      } catch {
        if(!capturedMarkets.length) return json({error:'Solana devnet is unavailable. Try again shortly.'},503);
        return json({mode:'captured',observedAt:featured.chain.observedAt,total:capturedMarkets.length,slot:featured.chain.slot,
          markets:capturedMarkets.map(r=>r.market),featuredAddress:featured.market.address,warning:'The live registry could not be read. Showing previously captured, finalized accounts.'});
      }
    }
    if(url.pathname!=='/api/audit') return json({error:'Unknown API route.'},404);
    const address=url.searchParams.get('market');
    if(!addressPattern.test(address ?? '')) return json({error:'Enter a Solana market account address.'},400);
    const capture=captures[address];
    if(url.searchParams.get('mode')==='captured') return capture ? json(capture) : json({error:'No capture exists for this address.'},404);
    try {
      const report=await memoize(cache,`a:${address}`,12000,async()=>auditAccount(await read(address,rpcOptions()),{fetchImpl}));
      return json(report);
    } catch (error) {
      if(capture && url.searchParams.get('mode')!=='live') return json(capture);
      const missing = error?.code==='NOT_FOUND' || /not found|does not exist|not a pm-AMM|invalid address|missing market|invalid.*public key/i.test(error?.message ?? '');
      return json({error:missing ? 'No supported pm-AMM market was found at this devnet address.' : 'The live market account could not be verified. No current verdict is available.'},missing ? 404 : 503);
    }
  };
}
