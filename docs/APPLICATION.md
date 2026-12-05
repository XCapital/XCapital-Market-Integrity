# XCapital Market Integrity | Submission copy

The [official event](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) publishes the submission requirements. Field names and character limits below were checked against the public submission interface delivered by the site. The owner supplies private contact, wallet and team information when submitting.

## Project Name

XCapital Market Integrity

## Short Description

A wallet-free Solana workbench that checks a prediction market’s payout against its rule and evidence, then exports a reproducible settlement review.

## Full Description (Markdown)

A market can pay the winning side and still leave a trader asking why. XCapital Market Integrity gives a resolution operator two practical choices: close the review with evidence, or ask the authority a precise question before explaining the payout.

**A settlement a reviewer can reproduce.** Our own pm-AMM market asked whether Bitcoin block 840,000 contained more than 3,000 transactions. Two Bitcoin indexers counted 3,050. Solana recorded YES. Follow four signed devnet transactions from funding and a trade through resolution to the redemption of 9.510989 test mUSDC. [Inspect the payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

**A settlement that needs clarification.** A third-party SOL market recorded NO at an inclusive Coinbase threshold of $72.30. The minute low was $72.23 and the high touched $72.30. A candle cannot tell the operator which tick the creator meant. The workbench exports a note asking for that rule and a JSON receipt tied to the same slot and digest. [Inspect the threshold](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured)

**Why pm-AMM and Solana.** A price chart alone cannot identify what paid. The market account, authority, collateral vault, outcome mints, resolution and claim are linked by the pm-AMM program on Solana. We check the market and its custody accounts at one finalized slot, then compare the recorded side with external evidence. A reviewer can replay a saved observation offline and inspect fresh sources separately.

During the hackathon we built the account reader, two rule adapters, wallet-free workbench, receipt verifier, operator exports, rule preflight and signed devnet lifecycle. Earlier XCapital research informed the review method. One operator controlled the demo wallet, seeded 50 test mUSDC, traded 5 test mUSDC gross and redeemed the winning tokens. The Bitcoin example used a known historical block. External users, attributable volume from other traders and fee revenue have not been independently established.

## Links

| Official field | Value |
| --- | --- |
| GitHub Repository | https://github.com/XCapital/XCapital-Market-Integrity |
| Demo URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/ |
| Pitch Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo |
| Technical Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical |

Both video pages have English narration, selectable captions, transcripts and downloadable MP4s. If a direct media link is preferred, the files are [pitch MP4](https://xcapital-market-integrity.skyguyeth.chatgpt.site/walkthrough.mp4) and [technical MP4](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical.mp4).

## Bounty Tracks

**Best use of the pm-AMM by PREDICT** (Spark). The project also addresses the main prediction-markets competition.

## Contact for judges and Team

The project owner enters their private email or Telegram in **How can judges reach you?** (300 characters maximum). Team lead, registered hackathon usernames, invitations, roles and linked wallet belong to the applicant. The official project name is **XCapital Market Integrity**, the team brand is **XCapital**, and the public maintainer profile is https://github.com/XCapital.

## Supplementary material

- Tagline: Don't trust the outcome. Verify it.
- Reproducible source, checksum and full public history: https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.1
- Short Description is 149 of 280 characters. Full Description is 2087 of 5,000 characters, including Markdown links. The counts apply to the text blocks above.

## Business potential and next milestone

The first customer to validate is a market operator handling payout questions. A pilot would use dispute tickets the operator already handles and measure whether a second reviewer can reproduce the decision and what missing rule prevents closure. The project has no documented paid customers or pilot results to report.

## Instructions for a judge

Open the workbench, read the Bitcoin comparison and follow the winning payout. Open the $72.30 review, check the inclusive threshold against the minute high, and download the operator note and JSON. Compare their slot and digest. Use the repository’s offline verifier to replay the same observation. [Workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Second case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured)

## Limits and disclosures

The app reviews supported rules on Solana devnet. The owned-market demonstration used known historical Bitcoin data and one operator. External RPC availability varies. A receipt can document a disagreement and has no power to reverse a payout. The operator retains authority over settlement.
