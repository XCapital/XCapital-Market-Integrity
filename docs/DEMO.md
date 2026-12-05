# Settlement Guard demonstration

## Watch the recorded demonstrations

The 57-second pitch opens with the Coinbase payout question, shows trades at the threshold, then rehearses HOLD and READY. At about 39 seconds it tests an altered receipt. At 48 seconds it opens the separate Bitcoin payout. The 69-second technical recording shows the source replay, both Guard decisions, receipt verification and the signed Bitcoin evidence. Each player includes the English transcript, captions and downloadable video. [Product recording](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical recording](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical)

## The first 30 seconds of a live walkthrough

| Time | Show | Say |
| --- | --- | --- |
| 0–7 s | The original Coinbase market and estimated resolution block time of 10:35:41 UTC. | “Solana recorded NO. Coinbase traded at the $72.30 threshold that minute. If you held the resolution key, when would you sign?” |
| 7–15 s | The early proposal in the Guard. | “Try a rule that uses the close. This operator proposed NO with 19 seconds left. HOLD. The price could still change.” |
| 15–23 s | Select **Wrong side**. | “Now the minute is complete. It closed at $72.24. Proposing YES still gives HOLD.” |
| 23–30 s | Select **Ready proposal**. | “Propose NO and the Guard returns READY. You can give another operator the exact decision to replay.” |

These are talking points for a live walkthrough. The original third-party market did not specify a minute-close rule. The Guard rehearses a proposed policy on dated observations. A READY rehearsal creates an unsigned decision record and zero transaction instructions. [Start the walkthrough](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard)

If a reviewer asks about equality, switch to a different proposed threshold of $72.24. At the $72.24 close, an inclusive comparison supports YES. This fourth case is available interactively. The recordings follow the original $72.30 proposals. [Rehearse equality](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=equality)

## Show what a second reviewer can check

1. **Replay the operator's decision.** Export the Guard decision JSON, then load it into the Guard's decision-file replay. Match the market, rule, chosen side, time and result. [Ready proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready)
2. **Inspect the original market.** Open the saved Coinbase review and read the market's recorded NO. An inclusive high of $72.30 gives YES under a touch rule. The $72.24 close gives NO under a close rule. The supplementary Coinbase tape puts eight $72.30 trades before the estimated resolution block time. The authority's governing tick remains unknown. Export the market receipt and replay it in the browser verifier. [Original review](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection) · [Market receipt verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify)
3. **Follow an actual signature.** Open the separate Bitcoin case. Two indexers counted 3,050 transactions against a rule of more than 3,000. Follow the fourth transaction on Solana devnet. It redeemed 9.510989 YES for 9.510989 test mUSDC. One test wallet performed this historical demonstration. [Signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Reproduce the archived evidence

From the repository root, install the locked dependencies with `npm ci`. The first three commands replay the archived material locally. The fourth makes fresh, read-only requests for the Bitcoin lifecycle.

```sh
node scripts/verify-trade-tape.mjs
npm run verify -- public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json
npm run verify:lifecycle
npm run verify:lifecycle -- --live
```

[Product video and captions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical video and captions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Source and release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
