// Share complete, dated successful reports between requests at the same edge location.
// A cached receipt retains its original observation slot, source readings and timestamps.
export function edgeHandler(handle, release) {
  return async (request, context, store = globalThis.caches?.default) => {
    const url=new URL(request.url);
    if(!store || request.method!=='GET' || !['/api/audit','/api/markets','/api/rule'].includes(url.pathname)) return handle(request);
    if(url.pathname==='/api/audit' && url.searchParams.get('mode')==='captured') return handle(request);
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
    if(cached) return send(cached);
    const response=await handle(request);
    if(!response.ok) return response;
    const result=await response.clone().json();
    const complete=url.pathname==='/api/rule' ? Boolean(result.expected) : result.mode==='live' && result.verdict?.status!=='unavailable';
    if(complete) {
      const ttl=result.market?.resolved ? 300 : url.pathname==='/api/markets'?60:15;
      const headers=new Headers(response.headers);headers.set('Cache-Control',`public, max-age=${ttl}`);
      const write=store.put(key.toString(),new Response(response.clone().body,{headers})).catch(()=>{});
      if(context?.waitUntil) context.waitUntil(write); else await write;
    }
    return response;
  };
}
