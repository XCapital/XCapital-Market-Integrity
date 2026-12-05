# XCapital Market Integrity | Application copy

Use the relevant blocks below when entering the application. The public submission page requires sign-in to display the form. Field labels, character limits and any additional signed-in fields could not be verified. The project owner supplies personal details, eligibility attestations and consents. [Official event](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)

| Field | Answer |
| --- | --- |
| Project name | XCapital Market Integrity |
| Team or organization | XCapital |
| Public maintainer profile | https://github.com/BigCapital777 |
| Tagline | Don't trust the outcome. Verify it. |
| Track | Prediction Markets |
| Sponsor integration | PREDICT pm-AMM on Solana devnet |
| Website / live demo | https://xcapital-market-integrity.skyguyeth.chatgpt.site/ |
| Demo video with captions and transcript | https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo |
| Direct video if a media URL is required | https://xcapital-market-integrity.skyguyeth.chatgpt.site/walkthrough.mp4 |
| Source repository | https://github.com/BigCapital777/XCapital-Market-Integrity |
| Release | https://github.com/BigCapital777/XCapital-Market-Integrity/releases/latest |
| On-chain evidence | https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle |

## Short description

A wallet-free Solana workbench that checks a prediction market’s recorded winner against its rule and evidence, then exports a reproducible settlement review.

## Project description

A trader can see which side got paid. A support operator still needs to explain why. XCapital Market Integrity starts with a pm-AMM market address, verifies the market, collateral vault and both outcome mints at one finalized Solana slot, then compares the recorded side with evidence for a supported rule.

Our own devnet market provides a case an operator can close. Two Bitcoin indexers counted 3,050 transactions in block 840,000. The market required more than 3,000, recorded YES and paid 9.510989 test mUSDC on redemption. Four signed transactions connect that evidence to an actual payout.

A third-party Coinbase market provides a case an operator should escalate. It recorded NO at an inclusive $72.30 threshold. The low was $72.23 and the high touched $72.30. A minute candle cannot identify the intended tick. The workbench exports a note asking the authority for that rule and a JSON receipt another reviewer can replay. No wallet is needed.

## User and problem

Prediction-market creators, resolution operators and support teams have to explain payouts. A winning-side field establishes what the authority recorded. It leaves the reviewer to establish which source, observation time and equality rule justify that decision. The tool makes that review reproducible and gives the operator a specific question when the evidence runs out.

## Why Solana and pm-AMM?

pm-AMM connects a market, authority, vault and two outcome mints through verifiable accounts and program-derived addresses. The resolution and redemption transactions identify what paid. The workbench joins this on-chain evidence to external observations while the original authority retains settlement control.

## Innovation and competition

A block explorer can show the transaction. A price chart can show a range. Market Integrity checks whether those records belong to the same settlement and whether the stated rule is precise enough to reproduce the winner. The threshold-touch case demonstrates why reporting ambiguity has practical value.

## What was built during the hackathon?

The team built the pm-AMM account reader, two rule adapters, wallet-free workbench, receipt verifier, operator handoff, rule preflight and the signed devnet lifecycle. Earlier XCapital research informed the evidence-review method. Its private applications and data are outside this release.

## Technical implementation

JavaScript runs the browser and read-only Worker or Node server. The code checks devnet identity, program ownership, account layout, derived addresses, token mints and authority fields. Bitcoin rules require both public indexers to agree after six confirmations. Coinbase uses two public interfaces to one venue. Archived observations retain their own timestamps. The strict live path enforces the registry freshness limit.

## Validation, traction and sponsor metrics

One operator-controlled test wallet funded the demonstration with 50 test mUSDC, made one purchase with 5 test mUSDC gross input, resolved the market and redeemed 9.510989 test mUSDC. The four signed transactions are public. The live directory measures markets discovered and names with supported rules. Neither count measures users acquired by XCapital. Independently acquired users, attributable external trading volume and fee revenue have not been established.

## Business potential and next milestone

The first customer to validate is a market operator handling payout questions. A pilot would use dispute tickets the operator already handles and measure whether a second reviewer can reproduce the decision and what missing rule prevents closure. The project has no documented paid customers or pilot results to report.

## Instructions for a judge

Open the workbench, read the Bitcoin comparison and follow the winning payout. Open the $72.30 review, check the inclusive threshold against the minute high, and download the operator note and JSON. Compare their slot and digest. Use the repository’s offline verifier to replay the same observation. [Workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Second case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured)

## Limits and disclosures

The app reviews supported rules on Solana devnet. The owned-market demonstration used known historical Bitcoin data and one operator. External RPC availability varies. A receipt can document a disagreement and has no power to reverse a payout. The public maintainer profile above is the project contact for repository matters. The applicant enters legal name, email, wallet or social handles, nationality and eligibility declarations personally if requested.
