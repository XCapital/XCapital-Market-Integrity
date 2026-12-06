# XCapital Market Integrity · Hackathon submission

## Project Name

XCapital Market Integrity

## Short Description

Settlement Guard checks a prediction-market payout before the operator signs. On a Solana devnet market, SOL touched $72.30 and closed at $72.24. Try a minute-close rule and see when the Guard withholds the resolution instruction.

## Full Description (Markdown)

A Solana devnet market recorded NO at approximately 10:35:41 UTC. Coinbase had already traded at the $72.30 threshold. The minute closed 19 seconds later at $72.24. The market question left the observation method unspecified. A subsequent transaction burned the position’s remaining 4.627804 YES tokens for zero test mUSDC. [Inspect the five finalized transactions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position)

A resolution operator has to choose a winner before holders can redeem their tokens. Try a minute-close rule on the archived market. Propose NO before close and Settlement Guard returns **HOLD**. Propose YES after close and it explains why the price supports NO. Propose NO and the Guard returns **READY**. A second reviewer can replay the decision without a wallet. This is a rehearsal of a proposed rule. [Try the three proposals](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early)

**Try changing the winner on a signed settlement.** On December 5 we published a second market’s rule before the price was known. The $56.69 threshold, market and creation signature were recorded by GitHub at 22:50:34 UTC. The 22:53 UTC Coinbase minute closed at $56.47. The authority signed the Guard’s READY · NO instruction and the winning position redeemed 10.086819 locally issued test tokens. All six transactions executed in LiteSVM. Change NO to YES and replay rejects the altered proposal. [Replay the signatures](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Check the advance publication time](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

On a compatible public devnet market, the Guard compares the rule, authority, market timing and price evidence before returning an unsigned pm-AMM instruction. The operator keeps the key. A separate public devnet Bitcoin example follows four finalized transactions through a 9.510989 test mUSDC redemption. One wallet ran that example against an already known result. [Check a market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live) · [Trace the Bitcoin payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

During the hackathon we built the Guard, pm-AMM reader, Coinbase and Bitcoin adapters, evidence replay and payout demonstrations. Earlier XCapital research informed the review method. The December 5 directory contained 7,964 binary accounts. Four matched a supported rule format. Independent operator use and revenue remain unmeasured. [Build history](https://github.com/XCapital/XCapital-Market-Integrity) · [Research lineage](https://github.com/XCapital/XCapital-Market-Integrity/blob/main/docs/LINEAGE.md)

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
