import {readFile,readdir,mkdir,rm,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,relative} from 'node:path';
import {build} from 'esbuild';
import {buildPublicSource,readPublicAssets} from './public-source.mjs';
import {browserRegistryModule} from './browser-registry.mjs';
import {embedCases} from '../src/initial.js';
import {verifyReceipt} from './verify.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=resolve(root,'dist');
await rm(dist,{recursive:true,force:true});
await mkdir(resolve(dist,'server'),{recursive:true});
const {commit: release}=await buildPublicSource(root,resolve(dist,'download'));
const assets={'/registry-client.js':(await browserRegistryModule(root)).toString('base64')},captures={};
async function scan(dir,base=dir) {
  for(const entry of await readdir(dir,{withFileTypes:true})) {
    const path=resolve(dir,entry.name);
    if(entry.isDirectory()) {await scan(path,base);continue;}
    if(!entry.isFile() || entry.name.startsWith('.')) continue;
    const data=await readFile(path);const route='/'+relative(base,path);
    assets[route]=data.toString('base64');
  }
}
for await(const {route,data} of readPublicAssets(root)) {
  assets[route]=data.toString('base64');
  if(/^\/evidence\/report-[\w-]+\.json$/.test(route)) {
    const report=JSON.parse(data.toString('utf8'));
    await verifyReceipt(report);
    if(report.mode!=='captured') throw new Error(`Invalid evidence capture: ${route}`);
    captures[report.market.address]=report;
  }
}
assets['/index.html']=Buffer.from(embedCases(Buffer.from(assets['/index.html'],'base64').toString('utf8'),captures)).toString('base64');
await scan(resolve(dist,'download'));
const worker=`import {createApi} from './src/api.js';import {createHandler,contentType} from './src/http.js';import {edgeHandler} from './src/edge.js';
const assets=${JSON.stringify(assets)};const captures=${JSON.stringify(captures)};let handler;
export default {async fetch(request,env,ctx){
  handler ??=edgeHandler(createHandler({api:createApi({captures,rpcUrl:env?.SOLANA_DEVNET_RPC_URL}),readAsset:async name=>{
    if(!Object.hasOwn(assets,name))return null;
    return {body:Uint8Array.from(atob(assets[name]),ch=>ch.charCodeAt(0)),type:contentType(name)};
  }}),${JSON.stringify(release)});return handler(request,ctx);
}};`;
await build({stdin:{contents:worker,resolveDir:root,sourcefile:'worker.js'},outfile:resolve(dist,'server','index.js'),bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',legalComments:'eof'});
try {const manifest=resolve(root,'.openai/hosting.json');await readFile(manifest);await mkdir(resolve(dist,'.openai'),{recursive:true});await copyFile(manifest,resolve(dist,'.openai/hosting.json'));} catch(e){if(e.code!=='ENOENT')throw e;}
console.log(`Built Worker with ${Object.keys(assets).length} resources and ${Object.keys(captures).length} checked captures.`);
