import {DIRECTORY_MAX_AGE_MS,recentDirectory} from './directory-view.js';
// Share complete, dated successful reports between requests at the same edge location.
// A cached receipt retains its original observation slot, source readings and timestamps.
export function edgeHandler(handle, release) {
  return async (request, context, store = globalThis.caches?.default) => {
    const url=new URL(request.url);
    if(!store || request.method!=='GET' || !['/api/audit','/api/markets','/api/rule'].includes(url.pathname)) return handle(request);
    if(url.searchParams.get('mode')==='captured') return handle(request);
    const key=new URL('/.cache/'+release+url.pathname,url.origin);
    const field=url.pathname==='/api/audit'?'market':url.pathname==='/api/rule'?'name':null;
    if(field) key.searchParams.set(field,url.searchParams.get(field) ?? '');
    const send = response => {
      const headers=new Headers(response.headers);
      headers.set('Cache-Control','no-store');
      return new Response(response.body,{headers,status:response.status});
    };
    let cached;
    try {cached=await store.match(key.toString());} catch { /* Optional edge cache. */ }
    const directory=url.pathname==='/api/markets';
    let previous;
    if(cached) {
      if(!directory)return send(cached);
      const age=Date.now()-Date.parse(cached.headers.get('X-Registry-Observed-At'));
      if(age>=0 && age<90000)return send(cached);
      if(age>=90000 && age<DIRECTORY_MAX_AGE_MS)previous=await cached.json();
    }
    const response=await handle(request);
    const result=response.ok ? await response.clone().json() : null;
    if(previous && result?.mode!=='live') {
      const recent=recentDirectory(previous);
      if(recent) {
        const headers=new Headers(cached.headers);
        headers.delete('Content-Length');headers.delete('Content-Encoding');
        return send(Response.json(recent,{headers}));
      }
    }
    if(!response.ok || result?.refreshDeferred)return response;
    const complete=url.pathname==='/api/rule' ? Boolean(result.expected) : result.mode==='live' && result.ruleStatus!=='unavailable' && result.verdict?.status!=='unavailable';
    if(complete) {
      const ttl=result.market?.resolved ? 300 : directory?Math.floor((DIRECTORY_MAX_AGE_MS-(Date.now()-Date.parse(result.observedAt)))/1000):15;
      if(!Number.isFinite(ttl) || ttl<=0)return response;
      const headers=new Headers(response.headers);
      if(directory)headers.set('X-Registry-Observed-At',result.observedAt);
      headers.set('Cache-Control',`public, max-age=${ttl}`);
      const write=store.put(key.toString(),new Response(response.clone().body,{headers})).catch(()=>{});
      if(context?.waitUntil) context.waitUntil(write); else await write;
    }
    return response;
  };
}
