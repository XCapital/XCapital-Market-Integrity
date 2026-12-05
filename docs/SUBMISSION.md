# XCapital Market Integrity

**One-line pitch**  
Give a Solana prediction-market reviewer a reproducible answer to “Does the evidence support the recorded winner?”

## Product pitch

A trader asks why NO paid when SOL touched $72.30. The operator has a signed settlement and a Coinbase candle. Which trade governed the payout? XCapital Market Integrity checks both records, compares the hypothetical minute-high YES and minute-close NO rules without changing the ambiguous verdict, and exports a note the authority can act on. [Inspect this real case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

The Bitcoin case can be closed from the evidence. Two indexers counted 3,050 transactions in block 840,000 against a threshold of 3,000. The market recorded YES. The signed claim paid 9.510989 test mUSDC. [Inspect the payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Why pm-AMM

The evidence starts with the protocol's native binary market identity, its settlement fields and its linked vault and mints. They let a reviewer connect one external observation with the specific outcome tokens whose payout is in question. Reviewing a price feed alone would miss the identity and authority checks. The application reads accounts without requesting a wallet or transaction signature. Settlement permissions stay with the protocol authority. [Protocol reference](https://predict-pm-amm.dev/llms.txt)

## Hackathon contribution and metrics

The devnet reader, evidence adapters, rule preflight, workbench, receipt format and replay tooling were built for this submission. XCapital's existing research practice informed how the product treats a source, a cutoff and an inconclusive outcome. [Research lineage](LINEAGE.md)

The workbench displays the total number of discovered accounts alongside the number with a supported outcome rule. The owned-market verdict links the two block records behind 3,050 > 3,000. These are measurements of registry coverage and evidence. We make no claim of acquired users, generated trading volume or fees. Both Coinbase interfaces report a single venue's SOL-USD tape. Their agreement supports the stated interpretation and cannot establish a creator's unstated choice of tick. The workbench can surface discrepancies for review. It has no settlement or dispute authority.


## Judge walkthrough

Open **Review the Bitcoin payout** from the homepage. Follow the winning payout, then use **Review the $72.30 decision** to compare the two possible observation rules and inspect the timing. Download the review note and JSON from the same observation. The signed payout and the ambiguous price case give the operator two different decisions to make. [Workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Narrated product video and transcript](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Source and verification](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
