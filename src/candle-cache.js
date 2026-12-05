// Only the Coinbase adapter writes here, after it has decoded both expected minutes.
export function candleCache(memory,origin,store=globalThis.caches?.default){
  const key=url=>new URL('/.cache/coinbase-http-date-v1/'+encodeURIComponent(url),origin).href;
  const waitSeconds=url=>Math.max(0,Math.ceil(((memory.get('pause:'+new URL(url).origin)?.until ?? 0)-Date.now())/1000));
  return {
    waitSeconds,
    paused(url){return waitSeconds(url)>0;},
    pause(url,delay){memory.set('pause:'+new URL(url).origin,{until:Date.now()+delay});},
    async get(url){
      let entry=memory.get(url);
      if(!entry||entry.until<=Date.now()){
        try{entry=store?await (await store.match(key(url)))?.json():null;}catch{entry=null;}
      }
      return entry?.until>Date.now()?entry.source:null;
    },
    async put(url,source,ttl){
      const entry={until:Date.now()+ttl*1000,source};
      if(memory.size>=128)memory.delete(memory.keys().next().value);
      memory.set(url,entry);
      if(store)try{await store.put(key(url),Response.json(entry,{headers:{'Cache-Control':'public, max-age='+ttl}}));}catch{/* Optional regional cache. */}
    }
  };
}
