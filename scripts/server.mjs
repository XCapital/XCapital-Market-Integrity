import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {readPublicAssets,readReviewerGuides} from './public-source.mjs';
import {renderLifecycle} from './lifecycle/page.mjs';
import {browserModule} from './browser-registry.mjs';
import {embedCases} from '../src/initial.js';
import {createApi} from '../src/api.js';
import {createHandler,contentType} from '../src/http.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const publicDir=resolve(root,'public');
const reports=await readdir(resolve(publicDir,'evidence'));
const captures={};
for(const name of reports.filter(n=>/^report-[\w-]+\.json$/.test(n))){
  const r=JSON.parse(await readFile(resolve(publicDir,'evidence',name),'utf8')); captures[r.market.address]=r;
}
const staticFiles=new Map([['/registry-client.js',await browserModule(root,'registry-client.js')]]);
staticFiles.set('/proof-review.js',await browserModule(root,'proof-review.js'));
staticFiles.set('/receipt-review.js',await browserModule(root,'receipt-review.js'));
staticFiles.set('/guard-bundle.js',await browserModule(root,'guard.js','public'));
for await(const {route,data} of readPublicAssets(root)) staticFiles.set(route,data);
for await(const {route,data} of readReviewerGuides(root)) staticFiles.set(route,data);
staticFiles.set('/lifecycle.html',Buffer.from(await renderLifecycle(staticFiles.get('/lifecycle.html').toString('utf8'),JSON.parse(staticFiles.get('/evidence/lifecycle.json')))));
staticFiles.set('/index.html',Buffer.from(embedCases(staticFiles.get('/index.html').toString('utf8'),captures)));
const api=createApi({captures,rpcUrl:process.env.SOLANA_DEVNET_RPC_URL});
const handle=createHandler({api, readAsset:async name=>{
  if(staticFiles.has(name)) return {body:staticFiles.get(name),type:contentType(name)};
  if(!name.startsWith('/source.git/') && !['/xcapital-market-integrity.zip','/release.json'].includes(name))return null;
  const dir=resolve(root,'dist','download');
  const path=resolve(dir,'.'+name);
  if(!path.startsWith(dir+sep)) return null;
  try {return {body:await readFile(path), type:contentType(name)};} catch {return null;}
}});
const arg = name => { const i=process.argv.indexOf(name); return i<0 ? undefined : process.argv[i+1]; };
const port=Number(arg('--port') ?? process.env.PORT ?? 3000);
const host=arg('--host') ?? '0.0.0.0';
createServer(async(req,res)=>{
  try {
    const request=new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:req.headers});
    const response=await handle(request);res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {res.writeHead(500);res.end('Request failed');}
}).listen(port,host,()=>console.log(`XCapital Market Integrity listening on ${port}`));
