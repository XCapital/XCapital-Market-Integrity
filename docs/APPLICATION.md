# XCapital Market Integrity | Submission copy

The [official event](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) publishes the submission requirements. Field names and character limits below were checked against the public submission interface delivered by the site. The owner supplies private contact, wallet and team information when submitting.

## Project Name

XCapital Market Integrity

## Short Description

A trader questions a payout on Solana. XCapital helps operators review existing pm-AMM markets with supported rules, even if someone else created them. Send a note and a JSON receipt a colleague can replay in their browser. No wallet needed.

## Full Description (Markdown)

A Solana market recorded NO. Coinbase shows SOL touched the inclusive $72.30 threshold. What should the operator tell the trader?

XCapital Market Integrity opens the market from its address and checks the recorded outcome against the rule and evidence. Compare two possible rules on the same completed Coinbase minute: an any-trade rule gives YES at the $72.30 high, and a last-trade rule gives NO at the $72.24 close. Solana recorded NO at 10:35:41 UTC, 19 seconds before the minute ended. These are hypothetical comparisons; the candle does not timestamp its high and cannot establish which tick governed settlement. The operator can send the authority a note asking for that detail and attach a JSON receipt tied to the same finalized slot and digest. [Review the saved Coinbase case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

Our own pm-AMM market shows a case the operator can close. The rule asked whether Bitcoin block 840,000 contained more than 3,000 transactions. Two indexers counted 3,050. Solana recorded YES. Four signed devnet transactions connect market creation, a trade, resolution and the redemption of 9.510989 test mUSDC. [Trace the payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

**Why Solana and pm-AMM.** The protocol links the market, settlement authority, collateral vault and outcome mints. Reading those accounts at one finalized slot establishes which tokens the authority settled. A second reviewer can [replay the exported JSON in their browser](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify). The saved Coinbase receipt reproduces the ambiguous verdict. Changing the recorded winner and recalculating the checksum fails because the account bytes still record NO. Replay checks consistency with the saved observations.

During the hackathon we built the account reader, two rule adapters, wallet-free workbench, receipt verifier, operator exports, rule preflight, observation-rule comparison and signed lifecycle. Earlier XCapital research informed the review method. One operator controlled the demo wallet, seeded 50 test mUSDC and traded 5 test mUSDC gross against a known historical Bitcoin block. External users, attributable volume from other traders and fee revenue have yet to be demonstrated.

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
- Current reproducible source and checksum: https://xcapital-market-integrity.skyguyeth.chatgpt.site/source
- Preserved preceding release and public history: https://github.com/XCapital/XCapital-Market-Integrity/releases/tag/v10.1.2
- Short Description is 241 of 280 characters. Full Description is 2375 of 5,000 characters, including Markdown links. The counts apply to the text blocks above.

## Business potential and next milestone

The first customer to validate is a market operator handling payout questions. A pilot would use dispute tickets the operator already handles and measure whether a second reviewer can reproduce the decision and what missing rule prevents closure. The project has no documented paid customers or pilot results to report.

## Instructions for a judge

Open the $72.30 review, compare the two hypothetical observation rules, and download the operator note and JSON. Compare their slot and digest. Select the exported JSON in the [browser verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify), then try the altered copy. For a confirmed payout, follow the Bitcoin claim. [Workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Review the $72.30 case](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

## Limits and disclosures

The app reviews supported rules on Solana devnet. The owned-market demonstration used known historical Bitcoin data and one operator. External RPC availability varies. A receipt can document a disagreement and has no power to reverse a payout. The operator retains authority over settlement.
