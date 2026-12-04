const kinds = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',mp4:'video/mp4',ico:'image/x-icon',png:'image/png',woff2:'font/woff2',zip:'application/zip',svg:'image/svg+xml',md:'text/markdown; charset=utf-8'};
export function contentType(path) {
  if(path.startsWith('/source.git/')) return /\/HEAD$|\/info\/(refs|packs)$/.test(path) ? 'text/plain' : 'application/octet-stream';
  return kinds[path.split('.').at(-1)] ?? 'application/octet-stream';
}
const securityHeaders = {
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.devnet.solana.com https://api.exchange.coinbase.com https://mempool.space https://blockstream.info; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
};
export function createHandler({api,readAsset}) {
  return async request=>{
    const url=new URL(request.url), path=url.pathname;
    if(path.startsWith('/api/')) {
      const res=await api(request);const headers=new Headers(res.headers);
      for(const [key,value] of Object.entries(securityHeaders)) headers.set(key,value);
      return new Response(res.body,{status:res.status,headers});
    }
    if(!['GET','HEAD'].includes(request.method)) return new Response('Read-only resource',{status:405,headers:securityHeaders});
    const routes={'/':'/index.html','/rulebook':'/rulebook.html','/source':'/source.html','/lifecycle':'/lifecycle.html'};
    const name=Object.hasOwn(routes,path)?routes[path]:path;
    if(!/^\/[A-Za-z0-9._/-]+$/.test(name) || name.includes('/.') || name.includes('//')) return new Response('Not found',{status:404,headers:securityHeaders});
    const file=await readAsset(name);
    if(!file) return new Response('Not found',{status:404,headers:securityHeaders});
    return new Response(request.method==='HEAD'?null:file.body,{headers:{...securityHeaders,'Content-Type':file.type,'Cache-Control':'no-cache'}});
  };
}
