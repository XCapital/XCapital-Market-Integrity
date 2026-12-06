# Operating and reproducing Market Integrity

A support operator reviewing a prediction-market payout can start with one Solana address, inspect the authority’s recorded winner, and download the evidence behind the assessment. The workbench reads the PREDICT pm-AMM program on **Solana devnet**. No wallet, account, API key or funds are required.

[Open the workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [English submission description](SUBMISSION.md) · [Narrated demonstration with captions and transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [English video scripts](DEMO.md) · [Devnet transaction evidence](DEVNET-RECEIPTS.md)

The main workbench opens the operator-owned Bitcoin market, and the homepage links directly to the Settlement Guard. Select **Trace the winning payout** to inspect all four finalized transactions. Use **Open saved audit** to review a verified release receipt without external providers, or **Run live audit** to request a current account observation. Every report names its mode and observation time. The release snapshot contains 7,964 discovered binary markets. Four names match the supported Bitcoin or Coinbase rule formats at finalized slot 529,702,985 on 5 December 2026 UTC. The live directory calculates both counts from the same finalized bank. Rule coverage includes ambiguous or unresolved cases. On the owned market the evidence immediately below the verdict shows **3,050 > 3,000 → YES**, with both block records.


For an operator handoff, select **Compare the $72.30 threshold touch**. Read the recorded side, reference outcome and candle range. **Download review note** gives the resolution authority the exact question to answer. Attach **Export JSON** from the same observation. The note includes its slot, timestamp, source links and receipt digest.

## Check a proposal before signing

The [Settlement Guard](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard) accepts a market address, the intended resolution authority's **public key** and a proposed side. It reads a finalized devnet bank. A market operator can also use the command line as a check before calling their own signer.

Create the policy name before opening a market. The following dated example reproduces the name used in the rehearsal. For a new market, substitute your future UTC minute and threshold.

```sh
node scripts/guard.mjs rule 2026-12-02T10:35:00Z 72.30
```

The versioned name binds Coinbase SOL-USD, a completed UTC minute, its closing trade price and an inclusive dollar threshold. Create the market before that minute starts and set its trading deadline no later than the end of the minute. In an operator script, pass the exact name you intend along with your chosen market and side.

```sh
node --use-env-proxy scripts/guard.mjs check "$MARKET_ADDRESS" "$AUTHORITY_PUBLIC_KEY" "$PROPOSED_SIDE" "$EXPECTED_RULE"
```

The command prints JSON to standard output. Exit code 0 means the guard prepared an unsigned pm-AMM resolution instruction. Exit code 2 means HOLD with a reason and a null instruction. Invalid command arguments exit with code 1. The check never accepts a wallet or submits a transaction. The authority can use its own signing process and should refresh a decision before signing. An independently initiated resolution remains possible.

## Replay the signed Coinbase settlement

For the December 5 test, GitHub recorded a commitment to the market address, creation signature and exact future rule at 22:50:34 UTC. The 22:53 UTC minute closed at $56.47, below the inclusive $56.69 threshold. The Guard’s early result was HOLD. After close it prepared a NO resolution, the operator signed that instruction and the winning position redeemed 10.086819 locally issued test tokens. All six transactions executed in LiteSVM with two pinned public devnet program binaries. The local slots, clock and collateral belong to that runtime. [Original commitment](https://github.com/XCapital/XCapital-Market-Integrity/blob/ae698410a0e60e78ab92527495f9574512096469/docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [GitHub workflow time](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

Open the proof viewer and select **Try a changed proposal**, then **Replay the recorded settlement**. For the offline evidence check, install the repository dependencies once and pass the downloaded packet to the verifier. It checks the signed transaction bytes, rule, price observations, resolution instruction and redemption. The archived HTTP responses describe a single venue. To corroborate the prices, open the two original source URLs printed by the verifier. [Proof viewer](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Original proof packet](../public/evidence/xci2-lifecycle.json)

```sh
npm ci
npm run verify:guard -- public/evidence/xci2-lifecycle.json
```

For a runtime replay, install the optional dependencies into a temporary directory, then download the hash-pinned pm-AMM and Metaplex executables from public devnet. The replay runs the six archived transactions in a fresh local bank and checks the account bytes and token balances. It uses no keypair or tokens. Creating a new temporary directory for each cache avoids overwriting a previous download.

```sh
guard_runtime=$(mktemp -d)
guard_programs=$(mktemp -d)
npm install --prefix "$guard_runtime" litesvm@1.6.3 @solana/kit@8.6.0 --no-audit --no-fund
node --use-env-proxy scripts/xci2/programs.mjs "$guard_programs"
NODE_PATH="$guard_runtime/node_modules" node scripts/xci2/runtime-replay.mjs public/evidence/xci2-lifecycle.json "$guard_programs"
```

The last command works offline with those cached files. For a fresh read of the pinned executables, omit the cache directory and use Node’s environment proxy support.

```sh
NODE_PATH="$guard_runtime/node_modules" node --use-env-proxy scripts/xci2/runtime-replay.mjs public/evidence/xci2-lifecycle.json
```

## Follow the public devnet Bitcoin market

The [market lifecycle](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle) shows the creation and funding of a new pm-AMM market, a purchase, the authority’s resolution and a winning-token redemption. Review all four signed transactions, or run `npm run verify:lifecycle -- --live` to independently replay the public evidence. [Operator instructions](LIFECYCLE.md)

## Try two real settlements

| Market | What the chain records | What the evidence supports |
| --- | --- | --- |
| [SOL ≥ $100 at 10:47 UTC](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw) | NO | Coinbase SOL-USD traded from $72.20 to $72.23 throughout the named minute on 2 December 2026. Its previous close was $72.23. All observations support NO under a spot-trade interpretation. |
| [SOL ≥ $72.30 at 10:35 UTC](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ) | NO | The low was $72.23 and the high was exactly $72.30. Equality satisfies the threshold. Which tick the authority meant matters, so the result remains ambiguous. |

Both contracts existed independently of XCapital. The workbench links to their actual resolution transactions. The Coinbase Exchange and Advanced Trade endpoints describe trades on one venue. Where settlement preceded the close of the observed minute, the report flags the timing of the retrospective comparison. It cannot certify the creator's unstated methodology.

## Run and reproduce

Install Node.js 24.5 or later, npm and Git. From the project root run:

```sh
npm ci
npm test
npm run build
npm start
```

Open `http://localhost:3000`. To run the live end-to-end checks on the bundled Worker, use `npm run smoke`. To check the visitor path including the browser RPC fallback, run `npm run smoke:workbench -- https://xcapital-market-integrity.skyguyeth.chatgpt.site`. Both smoke tests require a recent, full live directory and live account reports. To check the server path against a running instance, use `npm run smoke -- http://localhost:3000`. To compare archived output with current source records:

```sh
npm run verify -- public/evidence/report-EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw.json --live
node --use-env-proxy scripts/devnet-demo.cjs > settlement-live.json
```

Without `--live`, the verifier checks the receipt checksum, re-derives the addresses and replays the rules from the included evidence. With `--live`, it independently reads the account and market data again. The transaction verifier checks the original Ed25519 signatures and the resolution invocation reported in finalized execution metadata. Account snapshots and inner-instruction metadata rely on the RPC provider. A fresh archive can be produced with `node --use-env-proxy scripts/capture.mjs MARKET_ADDRESS`.

## Architecture and evidence boundaries

- **Solana reader** — `src/chain.js` pins the devnet genesis hash and pm-AMM program ID. Each inspection reads the market, collateral vault and YES/NO token mints at one finalized bank. It checks ownership, Anchor layout, derived addresses, token authorities and settlement encoding. The searchable directory enumerates every current 443-byte binary Market account across collateral mints in a single finalized bank. Registry discovery filters by the program, discriminator and size. Account inspection additionally checks the supported devnet mUSDC collateral. Other pm-AMM account types, including commitment vaults and group wrappers, are outside the binary directory.
- **Settlement adapters** — `src/coinbase.js` checks an explicit SOL-USD minute against both Coinbase interfaces and includes the previous close. `src/rules.js` interprets the exact name `XCI1:BTC:<height>:TXS><threshold>` using two Bitcoin explorers, an agreed block and six confirmations. The [rule preflight](https://xcapital-market-integrity.skyguyeth.chatgpt.site/rulebook) evaluates proposed names. Its default replays block 840000. Unrecognized market questions receive account checks without an inferred winner.
- **Reports** — `src/audit.js` combines account, lifecycle and evidence checks into a JSON receipt. `src/api.js` serves the queue at `/api/markets`, inspection at `/api/audit?market=ADDRESS` and preflight at `/api/rule?name=RULE`. The Exchange candle request uses ISO 8601 UTC, and Advanced Trade receives Unix seconds. Both requests explicitly identify XCapital with a User-Agent, including on retries. Successful responses for a completed historical minute can be reused for up to one hour. The optional `providerHttpDate` is the HTTP Date supplied with the venue response. It survives cache hits. A missing header stays missing. The application records its own audit time in `evidenceCheckedAt`. Legacy `responseDate` values retain their original bytes and unspecified origin. When the host cannot read an account, the workbench can verify its raw bytes through the visitor’s official devnet RPC connection. Bitcoin evidence and Coinbase Exchange support direct browser reads. A same-origin read-only adapter handles completed SOL-USD minutes from Advanced Trade. Rate-limit and incomplete responses are excluded. If the server returns a directory snapshot or is unavailable, the workbench reads the official Solana devnet endpoint from the visitor’s browser. It validates the genesis hash, program, account layout and finalized slot through the same decoder. The queue names the transport used. If both reads fail, an available dated directory stays searchable. `/api/markets?mode=live` requires the full live directory; `/api/markets?mode=captured` returns the release snapshot. Refresh the snapshot before packaging with `node --use-env-proxy scripts/refresh-directory.mjs`. A completed live audit retains its original timestamps when served from the edge cache for up to five minutes. Append `&mode=live` to require a live account read, or `&mode=captured` for the stored report. Missing external prices or contradictory observations remain visible.
- **Distribution** — the responsive interface uses browser-native JavaScript and a server-side Node or Worker adapter. `npm run build` makes a Worker and a sanitized, cloneable Git repository plus matching ZIP in `dist/download/`. A clean public checkout can build and run without hosting account metadata. `SOLANA_DEVNET_RPC_URL` can optionally specify a server-side devnet endpoint. Its genesis hash must match devnet. A configured endpoint is tried first. If it fails, other permitted providers can service the read. A method-specific denial leaves other methods available, and provider-wide throttles apply to both kinds of read.

Run `npm run smoke:coinbase` to check both featured cases on the public deployment. It requires fresh Solana observations, a valid receipt and complete responses from each Coinbase interface.

## Checking a hosted release

The [release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json) lists the public Git commit, archive size and SHA-256. Compare the downloaded ZIP using `sha256sum xcapital-market-integrity.zip`, or clone the public commit, build it and compare `dist/download/xcapital-market-integrity.zip` byte for byte.

Strict enumeration uses the configured devnet RPC, when supplied, and public providers including the Uniblock devnet gateway. Account reads have a separate provider order. The API honors Retry-After, applies a cooldown to repeatedly throttled providers and permits up to two bounded retries on eligible throttled providers. During an outage it can reuse a previous successful full read inside its original two-minute freshness window. The response retains the original slot and timestamp and marks a deferred refresh. Beyond that limit, a strict request fails with HTTP 503. Set the server-only `SOLANA_DEVNET_RPC_URL` to a project endpoint with finalized `getProgramAccounts` for additional capacity.

The browser and server share a relay for Coinbase Advanced Trade. When this relay is rate-limited, it returns HTTP 429 with the remaining retry delay. The workbench displays the retry time and avoids repeating the same blocked request through the visitor’s browser. A strict live review retains its unavailable verdict. The saved-audit link opens the original dated observation directly. An Exchange-only or RPC outage still permits the independent browser path. The retry timer travels in HTTP headers and does not change receipt verification.


## Public source and security

Download the ZIP at `/xcapital-market-integrity.zip` or clone the public source using the command on the [source page](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source). The public artifact uses a fresh Git history, checks files against a distribution policy and omits credentials and workspace metadata. Static responses share that policy. Source responses are linked directly in each report. The service reads public records and exposes no signing or trading endpoint.

[Technical audit](AUDIT.md) · [Judges’ assessment and competition](COMPETITION.md) · [Research lineage](LINEAGE.md) · [Hackathon requirements](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) · [Protocol documentation](https://predict-pm-amm.dev/llms.txt)


## Verify the original Coinbase holder’s position

Five signed transactions trace creation of the December 2 $72.30 market, a purchase, a partial sale, the authority’s NO resolution and settlement of the remaining losing position. The final transaction burned 4.627804 YES. The recipient and vault test mUSDC balances stayed unchanged. This establishes what happened to that position. The original question omitted the rule for choosing a price within the minute. [Settlement transaction](https://explorer.solana.com/tx/4Yn6EFWf96AJtxeaS2d7PwAS6GGHLTeCbLePJ2XubVjnnAmbvxrPmfg848tGVTa31B163DR8TDFSNJWQwQzhTmbo?cluster=devnet) · [Archived transaction data](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/settlement-position.json)

From a checkout with the locked dependencies installed, verify the signatures, market and amounts offline. Add `--live` to compare the archived transactions with a new read from finalized Solana devnet.

```sh
npm run verify:position
npm run verify:position -- --live
```


## Replay the public Solana devnet Coinbase settlement

The December 6 file contains the rule, five signed transactions, recorded accounts, early and wrong-side HOLD decisions, READY and token balance changes through redemption. The PM-AMM market address is `CRg9KBzdcNwbkTZHXRZQsZmj6xGeLfXZoZcNn3dWsu5T`. The winning side was YES and the raw claim was 9510799 six-decimal test mUSDC units.

```sh
npm run verify:public -- public/evidence/xci2-public-lifecycle.json
npm run verify:public -- public/evidence/xci2-public-lifecycle.json --live
```

Offline replay authenticates the signed messages, checks the bound future rule, reruns the decisions from recorded evidence and checks reported token movements. The live option fetches the devnet genesis hash, five finalized transactions with their metadata, and the block times for the captured account slots. Historical account bytes and original Coinbase HTTP responses are replayed from the packet. [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Signed claim](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet) · [Evidence packet](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/xci2-public-lifecycle.json)
