# XCapital Market Integrity

**One-line pitch**  
Give a Solana prediction-market reviewer a reproducible answer to “Does the evidence support the recorded winner?”

## Submission description

A pm-AMM market authority can settle a binary question with one instruction. The account tells traders who won. When someone asks why, a support operator has to find the original question, identify the right source and decide whether the evidence is precise enough to reproduce the answer.

XCapital Market Integrity does that review from a market address. It reads the finalized pm-AMM market, collateral vault and both outcome mints on Solana devnet. It verifies that the accounts belong together, identifies the settlement authority, and compares the recorded side with evidence for supported questions. The operator can download an English settlement review for the authority, with the recorded winner, reference outcome, next step and sources. The companion JSON receipt carries the same digest, slot and readings. A second reviewer can replay the decision without a wallet.

Two existing contracts show where that matters. On 2 December 2026 a market asked whether SOL would reach $100 on Coinbase at 10:47 UTC. The authority recorded NO. The previous minute closed at $72.23 and the named minute traded between $72.20 and $72.23, supporting NO under a spot-trade reading. An earlier market asked whether SOL would reach $72.30. It also settled NO. Its named minute traded between $72.23 and $72.30. Trades on both sides of the inclusive condition leave the answer dependent on which tick the creator meant. The workbench flags that settlement for review. [First market](https://explorer.solana.com/address/EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw?cluster=devnet) · [Threshold-touch market](https://explorer.solana.com/address/8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ?cluster=devnet)

A creator can prevent a similar ambiguity with the Bitcoin rule preflight. It specifies a block height, a strict transaction-count threshold and a six-confirmation policy. The workbench recognizes that rule when the exact machine-readable name appears in the verified pm-AMM account. The historical preflight can also run on its own.

## A market of our own

XCapital also created and funded a binary pm-AMM market on devnet, bought YES, resolved it against two Bitcoin explorers and redeemed the winning tokens. The public page links each stage to its signed transaction. One operator controlled this demonstration, using mock collateral and a historical block. [Open the verified lifecycle](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Why pm-AMM

The evidence starts with the protocol's native binary market identity, its settlement fields and its linked vault and mints. They let a reviewer connect one external observation with the specific outcome tokens whose payout is in question. Reviewing a price feed alone would miss the identity and authority checks. The application reads accounts without requesting a wallet or transaction signature. Settlement permissions stay with the protocol authority. [Protocol reference](https://predict-pm-amm.dev/llms.txt)

## Hackathon contribution and metrics

The devnet reader, evidence adapters, rule preflight, workbench, receipt format and replay tooling were built for this submission. XCapital's existing research practice informed how the product treats a source, a cutoff and an inconclusive outcome. [Research lineage](LINEAGE.md)

The workbench displays the total number of discovered accounts alongside the number with a supported outcome rule. The owned-market verdict links the two block records behind 3,050 > 3,000. These are measurements of registry coverage and evidence. We make no claim of acquired users, generated trading volume or fees. Both Coinbase interfaces report a single venue's SOL-USD tape. Their agreement supports the stated interpretation and cannot establish a creator's unstated choice of tick. The workbench can surface discrepancies for review. It has no settlement or dispute authority.


## Judge walkthrough

Open the owned market, follow the winning payout, then use **Review the $72.30 decision** to inspect a threshold touch. Download the review note and JSON from the same observation. The signed payout and the ambiguous price case give the operator two different decisions to make. [Workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Narrated product video and transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Source and verification](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
