# XCapital Market Integrity · Settlement Guard

A Solana devnet prediction market asked whether SOL would be at least **$72.30** on Coinbase. SOL touched **$72.30** and the minute closed at **$72.24**. The resolution block’s estimated time was **10:35:41 UTC**, with 19 seconds still on the clock. The market recorded **NO**. A subsequent transaction burned the position’s remaining **4.627804 YES** tokens for **zero test mUSDC**. Which price would you need before signing? [Inspect the position](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position) · [Finalized settlement transaction](https://explorer.solana.com/tx/4Yn6EFWf96AJtxeaS2d7PwAS6GGHLTeCbLePJ2XubVjnnAmbvxrPmfg848tGVTa31B163DR8TDFSNJWQwQzhTmbo?cluster=devnet)

Settlement Guard lets a prediction-market operator check a proposed winner before signing. **HOLD** gives the reason to wait or correct the proposal. **READY** identifies the side supported by a specified rule and the evidence available at the time. The resolution authority controls the signature.

[Try HOLD and READY](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard) · [Verify the signed public settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Watch the pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical video](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical)

[![Settlement Guard showing HOLD for a NO proposal at 10:35:41 UTC. The minute is still open, the rule outcome is pending and there is no instruction.](docs/media/settlement-guard.webp)](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early)

## A settlement an operator can replay on public Solana devnet

At **15:22:53 UTC on December 6**, a signed Solana devnet creation bound the market to the **15:28 UTC Coinbase SOL-USD minute close, at or above $61.43**. An early proposal returned HOLD. The minute closed at **$61.85** on both Coinbase interfaces. A proposal for NO returned HOLD. The matching YES proposal returned READY. The operator signed that instruction and redeemed **9.510799 test mUSDC**. The five finalized transactions cover creation and funding, a purchase on each side, resolution and claim. One test wallet performed the run. [Replay the public settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Finalized redemption](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

Select **Try a changed proposal** to check whether the other side would pass the same signatures. Add `--live` in the CLI for fresh finalized transaction and bank-time reads. Two Coinbase interfaces describe one venue. [Download the evidence](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/xci2-public-lifecycle.json) · [Verification commands](docs/OPERATIONS.md#replay-the-public-solana-devnet-coinbase-settlement)

## Earlier Coinbase experiment in LiteSVM

Would SOL close at or above **$56.69** in the 22:53 UTC minute on December 5? Before the minute began, we published the market address, exact rule and creation signature. GitHub recorded the matching workflow at **22:50:34 UTC**. The first proposed resolution returned **HOLD** while the observation window was open. [Read the original commitment](https://github.com/XCapital/XCapital-Market-Integrity/blob/ae698410a0e60e78ab92527495f9574512096469/docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [Check GitHub’s timestamp](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

After the minute ended, Coinbase Exchange and Advanced Trade both reported **$56.47**. The Guard returned **READY · NO**. The authority signed the matching pm-AMM resolution, and the winning position redeemed **10.086819 locally issued test tokens**. The six signed transactions executed in **LiteSVM**, using copies of the pm-AMM and Metaplex programs fetched from public Solana devnet and checked by hash. All slots and token balances in this example belong to the local runtime. The separate Bitcoin case below has public devnet finality.

Open the proof and select **Try a changed proposal** to see whether a different winner can pass the same signatures. Download the original JSON to check it locally. [Replay the December 5 settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Proof packet](public/evidence/xci2-lifecycle.json) · [Verification commands](docs/OPERATIONS.md#replay-the-signed-coinbase-settlement)

## Make the settlement decision

The original SOL market left the observation method unspecified. In this **unsigned historical rehearsal**, a proposed rule uses the **close of the 10:35 UTC minute, inclusive at $72.30**, on December 2, 2026. You can try each decision without a wallet.

| Operator proposal | Decision | Reason |
| --- | --- | --- |
| [NO at 10:35:41](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early) | **HOLD** | The minute still has 19 seconds to run. The closing trade is unknown at this point. |
| [YES after the minute ends](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=wrong-side) | **HOLD** | The completed minute closed at $72.24, below the $72.30 threshold. |
| [NO after the minute ends](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready) | **READY · NO** | The closing observation supports the proposed side. Export the decision JSON and replay it. |

To check the inclusive boundary, try a separate proposed threshold of $72.24 on the same candle. The $72.24 close equals that threshold, so a proposed YES returns READY. [Try equality](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=equality)

The rehearsal produces decision records and zero transaction instructions. Its proposed rule does not establish how the original operator chose NO. The original settlement transaction, market account bytes and Coinbase observations are available for a separate review. [Inspect the original market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection) · [Replay a market receipt](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify)

### What the trade records establish

The archived Coinbase Exchange and Advanced Trade responses agree on 55 trade IDs in the minute. Eight trades printed at $72.30 between 10:35:02.621261 and 10:35:18.852898 UTC, before the estimated Solana resolution block time. The last trade before that estimate was $72.26. The minute's final trade was $72.24. Both interfaces report one venue. A reviewer can now establish when the threshold was touched. The original authority's choice of tick remains unknown. [Archived responses](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/settlement-guard-tape.json) · [Offline tape verifier](scripts/verify-trade-tape.mjs)

<details>
<summary>See the original Coinbase market in the workbench</summary>

This saved review from v10.1.2 shows the authority's recorded NO beside the ambiguous reference outcome. The trade tape above adds timestamps to the threshold touches.

![Saved Coinbase market with recorded NO, an undetermined reference outcome and a request for the governing observation rule.](docs/media/threshold-review.webp)

</details>

### Connect an operator's own market

The Guard also provides a read-only devnet integration. A creator can bind a rule in a new market's actual name. For example, `XCI2:CB:SOL-USD:1M:CLOSE:20261202T1035Z:GE:72.30` names the product, time, closing-price method and inclusive threshold. A compatible market must start before its observation minute and stop trading by the close.

Open **Check a live devnet proposal** with the market address, the intended authority's public key and the proposed side. The Guard verifies the finalized account, authority, market timing and agreement between two post-close Coinbase responses. On a qualifying READY it can return an **unsigned** pm-AMM resolution instruction for the operator's signer. An unsupported market or a failed check returns HOLD with no instruction. The account read establishes the current name and timing fields. Historical proof of the name at creation would require its original transaction. Protocol tests exercise both YES and NO instruction layouts. The December 6 example above used a funded public devnet test wallet. Its creator signed the resolution separately and then claimed the winning tokens. Signing stays with the operator. [Operator check](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live) · [Integration source](src/settlement-guard.js)

For a venue integration, the CLI takes the operator's expected rule as its fourth argument and compares it with the rule read from the finalized account. Exit status `0` means READY with an unsigned instruction, `2` means HOLD and `1` indicates invalid arguments. [CLI and operating details](docs/OPERATIONS.md)

```sh
node scripts/guard.mjs rule 2026-12-02T10:35:00Z 72.30
node --use-env-proxy scripts/guard.mjs check "$MARKET_ADDRESS" "$AUTHORITY_PUBLIC_KEY" "$PROPOSED_SIDE" "$EXPECTED_RULE"
```

## Trace the Bitcoin payout on public Solana devnet

Our earlier Bitcoin demonstration ran a separate pm-AMM market on Solana devnet. The market name bound block **840,000** to a strict threshold of **more than 3,000 transactions**. Two public Bitcoin indexers reported **3,050**. One operator seeded 50 test mUSDC, bought YES with 5 test mUSDC, resolved YES after expiry and redeemed **9.510989 test mUSDC**. The Bitcoin result was known when this test market was created. [Open the transaction timeline](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

| Signed action | Finalized slot | Devnet transaction |
| --- | ---: | --- |
| Create and seed liquidity | 529,156,732 | [Open 4bfKRf2…QFic7P](https://explorer.solana.com/tx/4bfKRf2Gzf6cFhPJ8461SqFuBS8s9ydqCpF3vn1GRzRWZj5FK3ZVsw6FBEHGoDfydngFFFfcbvnQTHA9PVQFic7P?cluster=devnet) |
| Buy YES | 529,156,744 | [Open 3dpvmo4…3B2BiF](https://explorer.solana.com/tx/3dpvmo4zBhmW49j9oNLDxTkxJ3N8Wdfd7Vx1smmNfajB6C2ZwzePTLYd6hsFwxMZogMLfNDANMwLrAh9Y43B2BiF?cluster=devnet) |
| Resolve YES | 529,158,256 | [Open 4vsXTjM…gdJwU7](https://explorer.solana.com/tx/4vsXTjMWrjynEmQakTd6kNPbCt4gsnNsu9RYGxj5KKEMEiDohkqARtMXfQyKQxVSCXqzffScuGZKbkCBvXgdJwU7?cluster=devnet) |
| Claim winnings | 529,158,265 | [Open 4ikAzh9…ceFH68](https://explorer.solana.com/tx/4ikAzh94y7Gm4RNW8VkR65Q7MaJ6Fpsr5qAQAeUhjPRCqMiZAje6C268dvK2qUWvsGE5qWnn6xXadhMPr4ceFH68?cluster=devnet) |

## Where an operator would use it

A venue’s resolution operator decides when to release collateral to the winning side. FairLine, a separate pm-AMM project, illustrates the job in its public resolver. The script reads a Coinbase price, selects a side, checks the authority and calls the settlement instruction. An operator using Settlement Guard can check that decision before signing and give support a replayable record if a holder questions the result. Independent operator use and revenue remain unmeasured. [FairLine’s resolver](https://github.com/mohamedrabea104/fairline/blob/f2e1c43ad4cf869d8146b09fb07690dc81d06740/scripts/resolve-market.ts)

PREDICT's authority selects the winning side. Its Solana program ties that choice to a market, collateral vault and two outcome mints. The workbench checks their identities and reads the recorded winner. The outcome adapters cover specified Coinbase SOL-USD minute questions and Bitcoin block transaction counts. At finalized slot 529,702,985, four of 7,964 discovered binary market accounts matched a supported rule format. [Protocol](https://predict-pm-amm.dev/) · [Architecture and operating details](docs/OPERATIONS.md)

## Run it locally

Install Node.js 24.5 or later, Git and npm.

```sh
git clone https://github.com/XCapital/XCapital-Market-Integrity.git
cd XCapital-Market-Integrity
npm ci
npm test
npm run build
npm start
```

Open `http://localhost:3000`. Replay the signed Coinbase settlement, the four public devnet transactions and the original ambiguous price observation with these read-only commands.

```sh
npm run verify:public -- public/evidence/xci2-public-lifecycle.json
npm run verify:public -- public/evidence/xci2-public-lifecycle.json --live
npm run verify:guard -- public/evidence/xci2-lifecycle.json
npm run verify:lifecycle
node scripts/verify-trade-tape.mjs
npm run verify:position
npm run verify -- public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json
npm run verify:lifecycle -- --live
npm run smoke -- https://xcapital-market-integrity.skyguyeth.chatgpt.site
```

The current public site exposes a reproducible source ZIP and SHA-256 manifest. Compare `dist/download/xcapital-market-integrity.zip` from the corresponding public source with the site ZIP. The manifest also identifies its synthetic source snapshot. GitHub’s automatically generated archives use GitHub’s own packaging. [Release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/release.json) · [CI runs](https://github.com/XCapital/XCapital-Market-Integrity/actions/workflows/verify.yml)

## Review materials

- [Competition description and field-ready answers](docs/APPLICATION.md)
- [Technical audit and verification commands](docs/AUDIT.md)
- [Protocol lifecycle and evidence](docs/LIFECYCLE.md)
- [English demo scripts](docs/DEMO.md) and [accessible video transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo)
- [Assessment against the judging criteria](docs/COMPETITION.md) and [research lineage](docs/LINEAGE.md)
- [Security policy](SECURITY.md), [MIT license](LICENSE) and [third-party notices](docs/THIRD-PARTY.md)
