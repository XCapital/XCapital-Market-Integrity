import {build} from 'esbuild';
import {resolve} from 'node:path';

export async function browserModule(root, entry, directory='src') {
  const alias = entry === 'proof-review.js' || entry === 'guard-proof.js'
    ? {'@solana/web3.js':resolve(root,'src','guard-sdk-browser.js')} : undefined;
  const bundle=await build({alias,entryPoints:[resolve(root,directory,entry)],bundle:true,
    write:false,format:'esm',platform:'browser',target:'es2022',minify:true,banner:{js:'/*! Bundled dependency notices: /docs/THIRD-PARTY.md */'}});
  return Buffer.from(bundle.outputFiles[0].contents);
}
