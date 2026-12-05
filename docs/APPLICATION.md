# XCapital Market Integrity · Hackathon submission

## Project Name

XCapital Market Integrity

## Short Description

Would you sign NO when SOL touched $72.30? Settlement Guard checks a payout against the market rule before an operator signs. Try HOLD and READY, then replay a second market from a publicly declared price rule to a signed payout in a local Solana runtime.

## Full Description (Markdown)

A prediction market asked whether SOL would be at least $72.30 on Coinbase at 10:35 UTC. Solana recorded NO in a block timestamped approximately 10:35:41. That minute, SOL traded at $72.30 and closed at $72.24. If you held the resolution key, when would you sign?

**Settlement Guard** gives the operator a decision before signature. Open the wallet-free rehearsal and try a proposed minute-close rule on the archived market evidence. Propose NO at 10:35:41 and the Guard returns **HOLD** with 19 seconds remaining. Propose YES after the minute ends and it returns **HOLD** because the $72.24 close is below the inclusive $72.30 threshold. Propose NO after close and it returns **READY**. Download the decision and replay it. Two Coinbase interfaces agree on 55 trade IDs, including eight at the threshold before the estimated resolution block time. The historical authority's choice of tick remains unknown. The rehearsal is unsigned. [Try the three proposals](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard)

**We then tried it with the outcome still unknown.** On December 5 we published a different market’s address, creation signature and rule before its 22:53 UTC observation minute. GitHub recorded the matching workflow at 22:50:34 UTC. Would SOL close at or above $56.69? The Guard returned HOLD before close. Both Coinbase interfaces later reported $56.47. The authority signed the Guard’s READY · NO instruction and the winning position redeemed 10.086819 locally issued test tokens. All six signed transactions ran in LiteSVM with hash-checked copies of the public devnet programs. Replay the original proof or try changing the winner. [Verify the signed settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Read the prior commitment](https://github.com/XCapital/XCapital-Market-Integrity/blob/ae698410a0e60e78ab92527495f9574512096469/docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [Check its timestamp](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

An operator can run the same decision logic against an eligible public devnet market. The live check reads the current market name, authority and timing. When the evidence matches the proposal, it prepares an unsigned pm-AMM instruction for the operator’s signer. [Check an operator’s market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live)

**Why Solana?** On PREDICT pm-AMM, the designated authority resolves a particular market and holders redeem its winning tokens. The workbench checks the market account, authority, collateral vault and outcome mints. In our separate Bitcoin demonstration, two indexers counted 3,050 transactions in block 840,000. The market required more than 3,000. Four signed devnet transactions show creation, trade, resolution and the redemption of 9.510989 test mUSDC. One test wallet performed the run against a known historical result. [Follow the signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

**Who would use it?** A venue's resolution operator reviews a proposal before signing. If a trader later questions the payout, support can send the settlement rule, sources and recorded outcome to another reviewer. A pilot would measure time to a reproducible decision and count proposals that required a clearer rule. External operator adoption and revenue remain unmeasured.

During the hackathon we built the Guard, pm-AMM account reader, Coinbase and Bitcoin adapters, operator workbench, receipt verifier and devnet lifecycle. Earlier XCapital research informed the review method. The December 5 capture contains 7,964 binary market accounts. Four matched a supported outcome rule. [Replay a receipt](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify) · [Inspect the source](https://github.com/XCapital/XCapital-Market-Integrity)

## Links

| Official field | Value |
| --- | --- |
| GitHub Repository | https://github.com/XCapital/XCapital-Market-Integrity |
| Demo URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard |
| Pitch Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo |
| Technical Video URL | https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical |

## Sponsor track

**Best use of the pm-AMM by PREDICT · Spark.** The protocol supplies the binary market, authority, vault, mints and payout state that bind an outcome review to one settlement. The judge can inspect four finalized transactions from one demo wallet. The wallet seeded 50 test mUSDC and made one gross purchase of 5 test mUSDC. The swap put 4.90 test mUSDC into the vault. Its 0.10 test mUSDC fee was split equally between the protocol and the creator, who also made the purchase. [Archived trade balances](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/lifecycle.json)

The build has no documented external traders, external volume or commercial fee revenue. The sponsor assigns its greatest weight to attributable users, trades, volume and fees. [Official sponsor brief](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)

## Team and contact

The public team name is **XCapital**. The applicant supplies their registered teammates, linked wallet and preferred private contact in the official entry form. [Public maintainer profile](https://github.com/XCapital)
