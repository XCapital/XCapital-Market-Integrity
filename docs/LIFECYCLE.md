# XCapital’s own pm-AMM market

[Open the transaction timeline](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle). This is a devnet demonstration with mock USDC. One test wallet acts as creator, liquidity provider, buyer and claimant. Its activity is excluded from user or trading-traction claims.

The market name `XCI1:BTC:840000:TXS>3000` binds a historical Bitcoin rule to the Solana account. The answer was known before creation. The rule adapter requires six confirmations and agreement on the block hash and transaction count from mempool.space and Blockstream. The operator reads both sources again after the trading window and signs the resolution only when they support YES.

## Verify the published run

From a clean source checkout, install Node.js 24.5 or later, then run:

```sh
npm ci
npm test
npm run verify:lifecycle
npm run verify:lifecycle -- --live
npm run smoke:coinbase
```

The observed payout was 9.510989 mUSDC for 9.510989 YES. ClaimWinnings burned the winning balance and closed both outcome token accounts. The verifier checks the SPL burn and closure instructions and post-transaction lamport balances.

The offline verifier checks all four Ed25519 signatures, reconstructs the exact signed instruction messages and derives the market, mints and token accounts. It checks the funding, purchase, resolution order, token burn and mock USDC payout against recorded execution metadata. The live verifier reads all four transactions from a finalized Solana devnet RPC, revalidates the market and reads both Bitcoin sources. The signed messages establish what the authority authorized. Chain execution, token balances, slots and timestamps are observations from the RPC provider.

## Run a separate devnet demonstration

The signer is a local CLI. The public website serves reads and evidence only. Use a disposable devnet keypair outside the checkout. The operator needs at least 55 faucet mUSDC and enough test SOL for account rent and fees. The published run used a wallet funded with 0.05 devnet SOL. The endpoint, genesis, pm-AMM program and mock mint are fixed in the script.

```sh
npm run lifecycle -- check /path/to/devnet-wallet.json /path/to/demo-run
npm run lifecycle -- run /path/to/devnet-wallet.json /path/to/demo-run
```

The second command opens one market with a six-minute trading window, deposits 50 mUSDC, buys YES with 5 mUSDC and a signed minimum of 7.5 YES, then waits for the on-chain expiry. After resolution it claims the winnings and writes the verified public evidence and final audit into the run directory. The creator receives half the swap fee. No part of this exercise measures market demand.

Keep the run directory between invocations. Each signed transaction is journaled before broadcast. A resumed run reconciles its signature with finalized chain history. If a process was forcibly terminated, verify it is stopped before removing its `run.lock`. If an expired trade or claim has an uncertain history, inspect its signature and balances before changing the journal. Devnet providers can prune old transactions or reset the ledger. The release includes the original bytes for offline review.

The transaction layouts were cross-checked byte for byte against the reference SDK’s builders for initialize, deposit, swap, resolve and claim. The signer uses its own single-purpose instructions and the Solana transaction library. [Pinned pm-AMM IDL](https://github.com/sparkfun-labs/pm-amm/blob/d5b407b6dbb83272e7dcd5b767270d5fd64786f1/packages/sdk/src/idl/pm_amm.json)
