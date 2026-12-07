# XCapital Market Integrity · Hackathon submission

This page preserves the 6 December 2026 application materials for Studio Edition v11.4.0. The short and full descriptions in the submitted application were updated on 7 December. [7 December post-release research supplement on GitHub](https://github.com/XCapital/XCapital-Market-Integrity/blob/main/docs/research/2026-12-07-sol-threshold-sensitivity/README.md)

## Project Name

XCapital Market Integrity

## Short Description

Settlement Guard checks a prediction-market winner before the operator signs. Replay a Solana devnet market whose price rule was set in advance, see why the Guard withheld two proposals and verify a finalized 9.510799 test mUSDC payout.

## Full Description (Markdown)

An operator has to choose a winner before holders can redeem their outcome tokens. One Solana devnet market recorded NO at approximately 10:35:41 UTC. Coinbase had touched the $72.30 threshold and the minute later closed at $72.24. The market question left the observation method unspecified. A subsequent transaction burned the position’s remaining 4.627804 YES for zero test mUSDC. [Inspect the historical position](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position)

**We tested the operator’s decision while the result was still unknown.** On December 6 a signed creation fixed a $61.43 threshold before the 15:28 UTC Coinbase minute. The rule used the closing price and included equality. Before close, the Guard returned HOLD without an instruction. Both Coinbase interfaces later reported $61.85. A NO proposal returned HOLD. A YES proposal returned READY. The operator signed the matching pm-AMM resolution and redeemed **9.510799 test mUSDC on public Solana devnet**. One test wallet funded the market and bought both sides. [Trace the creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Open the claim](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

Open the proof without a wallet, then select **Try a changed proposal**. The verifier rejects the changed side and lets you restore the original. Five signatures authenticate the submitted instructions. Finalized transaction metadata records the actual payout. The CLI can compare the saved record with finalized public RPC data. Coinbase supplies the price. The authority controls signing. [Try the public proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Replay the decision rehearsal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early)

During the hackathon we built the Guard, pm-AMM reader, Coinbase and Bitcoin adapters, receipt verifier and settlement demonstrations. Earlier XCapital research informed the review method. The December 5 directory contained 7,964 binary accounts. Four matched a supported rule format. Independent operator use and revenue remain unmeasured. [Source and build history](https://github.com/XCapital/XCapital-Market-Integrity) · [Research lineage](https://github.com/XCapital/XCapital-Market-Integrity/blob/main/docs/LINEAGE.md)

## Links

| Official field | Value |
| --- | --- |
| GitHub Repository | https://github.com/XCapital/XCapital-Market-Integrity |
| Demo URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard |
| Pitch Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo |
| Technical Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical |

## Sponsor track

**Best use of the pm-AMM by PREDICT · Spark.** The protocol’s authority, market, collateral vault and two outcome mints bind each decision to its payout. The December 6 prospective case used one operator wallet, 50 test mUSDC of initial liquidity and two purchases of 5 test mUSDC gross each. The same wallet made the purchases and received the creator fee. Its winning position redeemed 9.510799 test mUSDC. All amounts are devnet test units. [Verify the five transactions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Signed purchase of YES](https://explorer.solana.com/tx/54ahVKBQQF1dgZXhXGqhaC3e4C4xz8doYXdnP62Sd9HsAQChoX4nhHJqdpJqG7fGh3HfXGusoqmpLpPsNJRTvngs?cluster=devnet) · [Signed purchase of NO](https://explorer.solana.com/tx/5cNv9TkuP2nxFtPi1C3GY3gW2GQv8NM29xDRgH6i9kR54HtFkMmpscMNef6vhjPU9omcqixEjHguDiowraJdDyWJ?cluster=devnet)

External traders, external volume and commercial fee revenue remain unmeasured. The sponsor gives the greatest weight to attributable users, trades, volume and fees. [Official sponsor brief](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)

## Team and contact

The public team name is **XCapital**. The applicant supplies their registered teammates, linked wallet and preferred private contact in the official entry form. [Public maintainer profile](https://github.com/XCapital)
