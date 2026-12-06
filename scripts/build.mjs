import {readFile,readdir,mkdir,rm,copyFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,relative} from 'node:path';
import {build} from 'esbuild';
import {buildPublicSource,readPublicAssets,readReviewerGuides} from './public-source.mjs';
import {renderLifecycle} from './lifecycle/page.mjs';
import {browserModule} from './browser-registry.mjs';
import {embedCases} from '../src/initial.js';
import {verifyReceipt} from './verify.mjs';
import {verifyGuardProof} from '../src/guard-proof.js';
import {inspectProof as verifyBitcoinLifecycle} from './lifecycle/verify.mjs';
import {verifySettlementPosition} from './verify-settlement-position.mjs';
import {verifyPublicXci2Lifecycle} from '../src/public-xci2-proof.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=resolve(root,'dist');
const guardPath = '/evidence/xci2-lifecycle.json';
const guardBytes = await readFile(resolve(root,'public' + guardPath));
const guardPacket = JSON.parse(guardBytes);
const guardProof = await verifyGuardProof(guardPacket);
if (!guardProof.signedCreation || !guardProof.signedMatch || !guardProof.signedClaim ||
    guardProof.earlySlot == null || guardProof.postSlot == null || BigInt(guardProof.claimRaw) <= 0n) {
  throw new Error('The featured proof requires signed market creation, a pre-close HOLD, signed resolution, post-state and a positive verified claim.');
}
const prior = JSON.parse(await readFile(resolve(root,'docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json'),'utf8'));
if (guardProof.scope !== 'local-validator' || guardProof.marketAddress !== prior.marketAddress ||
    guardProof.ruleName !== prior.ruleName || guardProof.createSignature !== prior.localCreationSignature) {
  throw new Error('The archived local run differs from its published pre-observation commitment.');
}

function evidenceEntry(path, environment, bytes) {
  return {path, environment, sha256:createHash('sha256').update(bytes).digest('hex')};
}

const bitcoinPath = '/evidence/lifecycle.json';
const bitcoinBytes = await readFile(resolve(root, 'public' + bitcoinPath));
await verifyBitcoinLifecycle(JSON.parse(bitcoinBytes));
const positionPath = '/evidence/settlement-position.json';
const positionBytes = await readFile(resolve(root, 'public' + positionPath));
await verifySettlementPosition(JSON.parse(positionBytes));
const publicPath = '/evidence/xci2-public-lifecycle.json';
const publicBytes = await readFile(resolve(root, 'public' + publicPath));
await verifyPublicXci2Lifecycle(JSON.parse(publicBytes));
const evidence = [
  evidenceEntry(publicPath, 'Solana devnet', publicBytes),
  evidenceEntry(guardPath, 'LiteSVM', guardBytes),
  evidenceEntry(bitcoinPath, 'Solana devnet', bitcoinBytes),
  evidenceEntry(positionPath, 'Solana devnet', positionBytes),
];

await rm(dist,{recursive:true,force:true});
await mkdir(resolve(dist,'server'),{recursive:true});
const {commit: release}=await buildPublicSource(root,resolve(dist,'download'));
const {version}=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
const archive=await readFile(resolve(dist,'download','xcapital-market-integrity.zip'));
const manifest={version,publicCommit:release,archive:'/xcapital-market-integrity.zip',
  bytes:archive.length,sha256:createHash('sha256').update(archive).digest('hex'),evidence};
await writeFile(resolve(dist,'download','release.json'),JSON.stringify(manifest)+'\n');
const assets={'/registry-client.js':(await browserModule(root,'registry-client.js')).toString('base64')},captures={};
assets['/proof-review.js']=(await browserModule(root,'proof-review.js')).toString('base64');
assets['/receipt-review.js']=(await browserModule(root,'receipt-review.js')).toString('base64');
assets['/guard-bundle.js']=(await browserModule(root,'guard.js','public')).toString('base64');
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
for (const entry of evidence) {
  if (!Object.hasOwn(assets, entry.path) ||
      createHash('sha256').update(Buffer.from(assets[entry.path], 'base64')).digest('hex') !== entry.sha256) {
    throw new Error('Verified evidence missing or changed in public assets: ' + entry.path);
  }
}
for await(const {route,data} of readReviewerGuides(root)) assets[route]=data.toString('base64');
assets['/lifecycle.html']=Buffer.from(await renderLifecycle(Buffer.from(assets['/lifecycle.html'],'base64').toString('utf8'),
  JSON.parse(Buffer.from(assets['/evidence/lifecycle.json'],'base64').toString('utf8')))).toString('base64');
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
await build({stdin:{contents:worker,resolveDir:root,sourcefile:'worker.js'},outfile:resolve(dist,'server','index.js'),bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',legalComments:'eof',banner:{js:'/*! Bundled dependency notices: /docs/THIRD-PARTY.md */'}});
try {const manifest=resolve(root,'.openai/hosting.json');await readFile(manifest);await mkdir(resolve(dist,'.openai'),{recursive:true});await copyFile(manifest,resolve(dist,'.openai/hosting.json'));} catch(e){if(e.code!=='ENOENT')throw e;}
console.log(`Built Worker with ${Object.keys(assets).length} resources and ${Object.keys(captures).length} checked captures.`);
