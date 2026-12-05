import directoryRelease from './directory-release.json' with {type:'json'};
import {listRegistry, readMarket, RPC_URL, DEVNET_GENESIS} from './chain.js';
import {auditAccount} from './audit.js';
import {auditMarketRule, parseRule} from './rules.js';

import {readAdvancedMinute} from './coinbase.js';
import {prepareGuardInstruction} from './settlement-guard.js';
import {OWNED_MARKET} from './review-case.js';
import {candleCache} from './candle-cache.js';
import {directoryView,recentDirectory} from './directory-view.js';

const providers = [RPC_URL, 'https://solana-devnet.api.onfinality.io/public', 'https://solana-devnet.g.alchemy.com/v2/demo'];
const registryProviders=[RPC_URL,'https://api.uniblock.dev/uni/v1/json-rpc?chainId=solana-devnet',...providers.slice(1)];
const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const json = (body,status=200,extraHeaders={}) => Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extraHeaders}});

// Keep only completed results in shared state. Worker request-scoped I/O must
// finish in the request that created it, even when two users arrive together.
async function memoize(cache, key, ageMs, load, usable = () => true) {
  const entry=cache.get(key);
  if(entry && Date.now()<entry.until) return entry.value;
  const value=await load();
  if(usable(value)) {
    if(cache.size>=100) cache.delete(cache.keys().next().value);
    cache.set(key,{until:Date.now()+ageMs,value});
  }
  return value;
}

export function createApi({captures = {}, queue = listRegistry, read = readMarket, fetchImpl = globalThis.fetch, rpcUrl} = {}) {
  const cache = new Map();
  const candles = new Map();
  const cooldowns = new Map();
  const featured=captures[OWNED_MARKET]?.market.address ?? Object.values(captures).find(r=>r?.verdict?.status==='corroborated')?.market.address;
  let lastDirectory=directoryRelease;
  // Genesis and the account read must come from the same provider. Each fallback
  // repeats the complete operation; there is no cross-provider page aggregation.
  async function fromProviders(operation, endpoints, method, deadline=Date.now()+18000, retries=2) {
    let lastError;
    const failures=[];
    const candidates=[...new Set((retries===2?[rpcUrl,...endpoints]:endpoints).filter(Boolean))];
    for (const endpoint of candidates) {
      const methodKey=method+'@'+endpoint;
      const general=cooldowns.get(endpoint);
      const paused=general?.until>Date.now()?general:cooldowns.get(methodKey);
      if(paused?.until>Date.now()){
        failures.push(paused.reason);lastError=new Error(paused.reason);continue;
      }
      const remaining=deadline-Date.now();
      if(remaining<=0){lastError??=new Error('RPC deadline exceeded');break;}
      try {
        const nodeFetch=async(target,options)=>{
          const hashCall=JSON.parse(options.body).method==='getGenesisHash';
          if(hashCall && genesis.get(endpoint)>Date.now())return Response.json({jsonrpc:'2.0',id:1,result:DEVNET_GENESIS});
          const response=await fetchImpl(target,options);
          if(hashCall && response.ok){
            const packet=await response.clone().json();
            if(packet.jsonrpc==='2.0' && packet.id===1 && packet.result===DEVNET_GENESIS)genesis.set(endpoint,Date.now()+60000);
          }
          return response;
        };
        const result=await operation({fetchImpl:nodeFetch,rpcUrl:endpoint,signal:AbortSignal.timeout(Math.min(remaining,6000))});
        cooldowns.delete(endpoint);
        cooldowns.delete(methodKey);
        return result;
      }
      catch (error) {
        lastError=error;
        const reason=String(error?.message ?? '');
        const match=reason.match(/^Devnet RPC (getGenesisHash|getProgramAccounts|getMultipleAccounts): HTTP (\d{3})$/);
        const network=reason.match(/^Devnet RPC (getGenesisHash|getProgramAccounts|getMultipleAccounts): network request failed$/);
        const reasonLabel=match ? `${match[1]} HTTP ${match[2]}` : network ? `${network[1]} network request failed`
          : Number.isInteger(error.rpcCode) ? `${error.rpcMethod} RPC error ${error.rpcCode}`
          : error?.name==='TimeoutError' ? 'RPC timeout' : 'RPC response or account validation failed';
        failures.push(reasonLabel);
        const rpcStatus={429:429,503:503,[-32429]:429,[-32005]:503};
        const retryStatus=error.status ?? rpcStatus[error.rpcCode];
        if([403,429,502,503,504].includes(retryStatus)){
          // A 403 for one method does not revoke access to other methods.
          const key=retryStatus===403 && match?.[1]===method ? methodKey : endpoint;
          const failures=(cooldowns.get(key)?.failures??0)+1;
          const backoff=retryStatus===403 ? 300000 : Math.min(60000,1500*2**Math.min(6,failures-1));
          const hold=error.retryAfterMs ?? backoff;
          cooldowns.set(key,{until:Date.now()+hold,reason:reasonLabel,failures,retryable:retryStatus!==403});
        }
      }
    }
    const now=Date.now();
    const availableAt=endpoint=>Math.max(cooldowns.get(endpoint)?.until??0,cooldowns.get(method+'@'+endpoint)?.until??0);
    const firstRetry=Math.min(...candidates.map(availableAt));
    const transient=candidates.filter(endpoint=>cooldowns.get(endpoint)?.retryable && availableAt(endpoint)+1000<deadline);
    if(retries && transient.length) {
      const wake=Math.max(now,Math.min(...transient.map(availableAt)));
      if(wake+1000<deadline) {
        await new Promise(resolve=>setTimeout(resolve,wake-now));
        return fromProviders(operation,transient,method,deadline,retries-1);
      }
    }
    if(firstRetry>now)lastError.retryInSeconds=Math.ceil((firstRetry-now)/1000);
    lastError.providerFailures=failures;
    throw lastError;
  }
  const genesis=new Map();
  const readCached = address => memoize(cache,`account:${address}`,45000,()=>fromProviders(
    options=>read(address,options),['https://solana-devnet.gateway.tatum.io',...providers],'getMultipleAccounts'));
  return async request => {
    const url = new URL(request.url);
    if(request.method!=='GET') return json({error:'Use GET for this read-only API.'},405);
    if (url.pathname === '/api/guard') {
      const fields = ['market', 'authority', 'side'];
      const params = url.searchParams;
      const marketAddress = params.get('market');
      const authority = params.get('authority');
      const proposedSide = params.get('side');
      if ([...params.keys()].some(key => !fields.includes(key)) ||
          fields.some(key => params.getAll(key).length !== 1) ||
          !addressPattern.test(marketAddress ?? '') || !addressPattern.test(authority ?? '') ||
          !['YES', 'NO'].includes(proposedSide)) {
        return json({error:'Enter one devnet market address, one authority public key and a YES or NO proposal.'},400);
      }
      const endpoints = [...new Set([rpcUrl, RPC_URL, 'https://solana-devnet.gateway.tatum.io'].filter(Boolean))];
      const deadline = AbortSignal.timeout(18000);
      let result;
      for (const endpoint of endpoints) {
        const signal = AbortSignal.any([request.signal, deadline, AbortSignal.timeout(7000)]);
        result = await prepareGuardInstruction({marketAddress, authority, proposedSide, signal},
          {rpcUrl:endpoint, fetchImpl});
        if (result.code !== 'ACCOUNT_UNAVAILABLE' || deadline.aborted || request.signal.aborted) break;
      }
      return json(result);
    }
    if(url.pathname==='/api/coinbase/advanced') {
      const minute=url.searchParams.get('minute');
      if(!/^\d{9,10}$/.test(minute??'') || Number(minute)%60!==0 || Number(minute)+60>Date.now()/1000) return json({error:'Expected a completed UTC minute.'},400);
      const candleStore=candleCache(candles,url.origin);
      const source=await readAdvancedMinute(Number(minute),fetchImpl,candleStore);
      if(source.error){
        if(/^HTTP 429\b/.test(source.error)){
          const wait=candleStore.waitSeconds(source.links.data);
          return json({error:source.error},429,wait>0?{'Retry-After':String(wait)}:{});
        }
        return json({error:source.error},503);
      }
      const rows=[source.previous,source.candle].map(c=>({start:c.timestamp,low:c.low,high:c.high,open:c.open,close:c.close,volume:c.volume}));
      // A CDN can replace the HTTP Date of this proxy response.
      return Response.json({candles:rows},{headers:{'Cache-Control':'no-store',
        ...(source.providerHttpDate ? {'X-Coinbase-Http-Date':source.providerHttpDate} : {})}});
    }
    if(url.pathname==='/api/rule') {
      const name=url.searchParams.get('name') ?? '';
      if(!parseRule(name)) return json({error:'Enter an exact XCI1 Bitcoin block transaction-count rule.'},400);
      try {
        return json(await memoize(cache,`r:${name}`,15000,()=>auditMarketRule({name,resolved:false,winningSide:0},{fetchImpl})));
      } catch { return json({error:'The Bitcoin evidence request could not be completed.'},503); }
    }
    if(url.pathname==='/api/markets') {
      const mode=url.searchParams.get('mode');
      if(mode==='captured') return json(directoryView(directoryRelease,'captured',featured));
      try {
        const live=await memoize(cache,'queue',90000,async()=>{
          const index=await fromProviders(async options=>{
            const directory=await queue(options);
            if(!Array.isArray(directory.markets) || directory.markets.length!==directory.total) throw new Error('RPC returned an incomplete registry.');
            return directory;
          },registryProviders,'getProgramAccounts');
          lastDirectory=index;
          return directoryView(index,'live',featured);
        });
        return json(live);
      } catch (error) {
        if(lastDirectory!==directoryRelease) {
          const recent=recentDirectory(directoryView(lastDirectory,'live',featured));
          if(recent)return json(recent);
        }
        if(mode==='live') return json({error:'A complete finalized live directory is temporarily unavailable.',diagnostics:error.providerFailures},503,
          error.retryInSeconds ? {'Retry-After':String(error.retryInSeconds)} : {});
        return json({...directoryView(lastDirectory,'captured',featured),
          warning:'Live registry temporarily unavailable. The entire directory below is from the displayed finalized slot.'});
      }
    }
    if(url.pathname!=='/api/audit') return json({error:'Unknown API route.'},404);
    const address=url.searchParams.get('market');
    if(!addressPattern.test(address ?? '')) return json({error:'Enter a Solana market account address.'},400);
    const capture=captures[address];
    if(url.searchParams.get('mode')==='captured') return capture ? json(capture) : json({error:'No capture exists for this address.'},404);
    try {
      const candleStore=candleCache(candles,url.origin);
      const report=await memoize(cache,`a:${address}`,12000,async()=>auditAccount(await readCached(address),{fetchImpl,candles:candleStore}),r=>r.ruleStatus!=='unavailable');
      // The browser uses this same Advanced Trade relay. Throttle information
      // is HTTP transport metadata, separate from the reproducible receipt.
      if(report.ruleStatus==='unavailable'){
        const source=report.evidence.find(s=>s.name==='Coinbase Advanced Trade' && /^HTTP 429\b/.test(s.error??''));
        const wait=source?candleStore.waitSeconds(source.url):0;
        const selected=capture && url.searchParams.get('mode')!=='live'?capture:report;
        return json(selected,200,wait>0?{'X-Coinbase-Advanced-Retry-After':String(wait)}:{});
      }
      return json(report);
    } catch (error) {
      if(capture && url.searchParams.get('mode')!=='live') return json(capture);
      const upstream = String(error?.message ?? '').match(/Devnet RPC (getGenesisHash|getMultipleAccounts): HTTP (\d{3})/);
      const diagnostics = upstream ? {stage:upstream[1],upstreamStatus:Number(upstream[2])} : {stage: 'account verification'};
      const missing = error?.code==='NOT_FOUND' || /not found|does not exist|not a pm-AMM|invalid address|missing market|invalid.*public key/i.test(error?.message ?? '');
      return json({diagnostics,error:missing ? 'No supported pm-AMM market was found at this devnet address.' : 'The live market account could not be verified. No current verdict is available.'},missing ? 404 : 503,
        !missing && error.retryInSeconds ? {'Retry-After':String(error.retryInSeconds)} : {});
    }
  };
}
