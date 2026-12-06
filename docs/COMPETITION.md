# Which settlement can an operator defend?

The first prospective user is a resolution operator at a venue that creates PREDICT pm-AMM markets. The operator must choose a side and sign. Once the protocol records a winner, holders can claim collateral. The same venue's support team may later have to explain that outcome to a trader.

## One prospective decision on public Solana devnet

At **15:22:53 UTC on December 6**, a signed Solana devnet creation bound the market to the **15:28 UTC Coinbase SOL-USD minute close, at or above $61.43**. An early proposal returned HOLD. The minute closed at **$61.85** on both Coinbase interfaces. A proposal for NO returned HOLD. The matching YES proposal returned READY. The operator signed that instruction and redeemed **9.510799 test mUSDC**. The five finalized transactions cover creation and funding, a purchase on each side, resolution and claim. One test wallet performed the run. [Replay the public settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Finalized redemption](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

## What changes before signature

Consider one Coinbase SOL-USD minute with a $72.30 high, a $72.24 close and an inclusive $72.30 threshold. “Did any trade touch $72.30?” and “Did the minute close at or above $72.30?” have different answers. At 10:35:41 UTC the final close was still unknowable. The archived trade tape identifies eight $72.30 trades before the estimated Solana resolution block time. Even with their timestamps, the original authority's choice of observation remains unknown. [Archived Coinbase responses](https://xcapital-market-integrity.skyguyeth.chatgpt.site/evidence/settlement-guard-tape.json)

Settlement Guard lets a reviewer test a **specific minute-close policy**. A premature NO produces HOLD. A YES proposal after close produces HOLD. A NO proposal after close produces READY. The reviewer can export the decision and reproduce it. This browser example uses historical evidence and a proposed rule. An original receipt preserves the third-party market's recorded NO and ambiguous interpretation. [Try the Guard](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard) · [Inspect the original receipt](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

A creator can state the exact close rule in a new market's name. The live devnet check verifies the current name, the intended authority, trading window and post-close evidence. It can prepare an unsigned resolution instruction for a matching side. Signing remains with the authority. Verifying the name as originally published requires the creation transaction. The funded public devnet Bitcoin lifecycle predates the Coinbase integration. [Live operator check](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live)

We exercised this workflow on a new local market while its future price was still unknown. GitHub recorded the commitment to the market address, creation signature and $56.69 rule at 22:50:34 UTC. The 22:53 UTC Coinbase minute closed at $56.47. The rule supported NO, the signed resolution matched the Guard’s instruction, and the position redeemed 10.086819 locally issued test tokens in LiteSVM. The six signed transactions and changed-proposal test are reproducible. The result demonstrates operator execution. Demand from independent operators remains unmeasured. [Verify the settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Check the public commitment](https://github.com/XCapital/XCapital-Market-Integrity/commit/ae698410a0e60e78ab92527495f9574512096469) · [GitHub timestamp](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

## How it fits the market

| Existing system | What its users already get | Where XCapital fits |
| --- | --- | --- |
| [PREDICT pm-AMM](https://predict-pm-amm.dev/) | The designated authority selects the winner. The program settles outcome tokens and pays a winning claim. | The operator checks an explicit rule, timestamp and proposed side before authorizing a result. The authority retains control of signing. |
| [Polymarket resolution](https://docs.polymarket.com/concepts/resolution) | Published market rules identify the resolution source and criteria. UMA provides proposal and challenge procedures on markets that use it. | XCapital provides a portable decision or review for supported pm-AMM markets on Solana. Any formal dispute remains with the venue. |
| [Jupiter Prediction](https://developers.jup.ag/docs/prediction) | Market rules, results, positions and outcome redemption. | A venue operator can reproduce the observations used in the review and explain an unresolved discrepancy. |

## Evidence a judge can check

| Question | Evidence | Scope |
| --- | --- | --- |
| Does the problem occur? | A third-party market recorded NO. Its resolution block time was estimated at 10:35:41, 19 seconds before the end of the named Coinbase minute. The market recorded NO, and a later transaction burned the position’s remaining 4.627804 YES for zero test mUSDC. [View the original position](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position) | The original question omitted the observation method. The receipt supports escalation for clarification. |
| What can an operator do? | Select the early, wrong-side and ready proposals in the Guard, then export and replay the decision. | All three are unsigned rehearsals against the same historical window. |
| Why Solana? | The market authority, outcome mints, collateral vault and resolution transaction identify the specific payout. Four finalized devnet transactions on a separate Bitcoin market include a 9.510989 test mUSDC redemption. | One operator used one test wallet and a known historical Bitcoin block. |
| How broad is coverage? | Four accounts matched the supported Bitcoin or Coinbase rule formats in the dated 7,964-account binary directory. | Directory discovery, rule coverage and measured usage have different denominators. |
| What did the team build? | The decision workflow, pm-AMM account reader, observation adapters, market workbench, receipt verifier and devnet lifecycle. | Earlier XCapital research informed the review method. [Research lineage](LINEAGE.md) |

FairLine, a separate project, publicly documents a resolver that reads Coinbase prices, selects a side and signs a pm-AMM resolution. Its implementation shows the operator’s task. Independent use of Settlement Guard remains unmeasured. [Resolver source](https://github.com/mohamedrabea104/fairline/blob/f2e1c43ad4cf869d8146b09fb07690dc81d06740/scripts/resolve-market.ts)

A pilot with a venue could compare the time needed to reproduce a settlement decision and record which rules require clarification. No external pilot results, paying customers or fee revenue are documented. The sponsor's separate pm-AMM award gives the greatest weight to attributable users, trades, volume and fees. The Dec 6 case adds one operator’s two purchases of 5 test mUSDC gross and a verified claim. [Main judging criteria and sponsor brief](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)
