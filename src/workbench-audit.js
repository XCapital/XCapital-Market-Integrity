import {parseGuardRule} from './settlement-guard.js';
import {readMarket} from './chain.js';
import {auditAccount} from './audit.js';

// Solana and Exchange allow cross-origin public reads. Advanced Trade is fetched by
// the same-origin server adapter because its public candle endpoint does not enable CORS.
export async function workbenchAudit(address,serverRead,{origin,signal,fetchImpl=globalThis.fetch}={}){
  let fallback,serverError,advancedRetryAt;
  try{
    fallback=await serverRead(headers=>{
      const delay=Number(headers.get('X-Coinbase-Advanced-Retry-After'));
      const time=Date.now()+delay*1000;
      if(Number.isSafeInteger(delay) && delay>0 && Number.isFinite(new Date(time).getTime()))advancedRetryAt=time;
    });
    if(!fallback || fallback.market?.address!==address || !['live','captured'].includes(fallback.mode))throw Error('Unexpected account receipt.');
    if(fallback.mode==='live' && fallback.ruleStatus!=='unavailable')return {report:fallback,transport:'server'};
    if(advancedRetryAt>Date.now() && fallback.rule?.kind==='coinbase-minute-range'){
      const saved=fallback.mode==='captured';
      const relayLimited=fallback.evidence?.some(source=>source.name==='Coinbase Advanced Trade' && /^HTTP 429\b/.test(source.error??''));
      if(saved || relayLimited)return {report:fallback,transport:saved?'saved':'server',advancedRetryAt};
    }
  }catch(error){fallback=null;serverError=error;}
  signal?.throwIfAborted();
  try{
    const account=await readMarket(address,{fetchImpl,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)});
    const readEvidence=async(target,options)=>{
      const url=new URL(target);
      // XCI2 requires exact source response text. The legacy range relay normalizes decimal fields.
      if(url.hostname==='api.coinbase.com' && !parseGuardRule(account.name)){
        const proxy=new URL('/api/coinbase/advanced',origin);
        proxy.searchParams.set('minute',String(Number(url.searchParams.get('start'))+60));
        const response=await fetchImpl(proxy,{signal:options.signal,cache:'no-store'});
        if(!response.ok)return response;
        const upstream=response.headers.get('X-Coinbase-Http-Date');
        const headers=new Headers({'Content-Type':'application/json'});
        if(upstream && Number.isFinite(Date.parse(upstream)))headers.set('Date',new Date(upstream).toUTCString());
        return new Response(response.body,{headers});
      }
      // The browser supplies its own User-Agent. No credentials leave the origin.
      return fetchImpl(url,{headers:{Accept:'application/json'},signal:options.signal,credentials:'omit'});
    };
    const report=await auditAccount(account,{fetchImpl:readEvidence,signal});
    if(report.ruleStatus!=='unavailable' || !fallback || fallback.mode==='live')return {report,transport:'browser-rpc'};
  }catch(error){
    if(signal?.aborted || !fallback)throw serverError??error;
  }
  return {report:fallback,transport:fallback.mode==='live'?'server':'saved'};
}
