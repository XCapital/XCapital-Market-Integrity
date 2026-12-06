# Settlement Guard demonstration

## Watch the December 6 recordings

The 43-second product pitch opens on the ambiguous $72.30 historical market. It follows the new market’s signed creation, early HOLD, post-close side check, YES resolution and 9.510799 test mUSDC redemption on public devnet. The 55-second technical recording follows the five signed transactions and shows what can be verified offline and through a fresh finalized RPC read. Both clips have English narration, selectable captions and a transcript. [Watch the pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Watch the technical recording](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical)

## The first 30 seconds of a live walkthrough

| Time | Show | Say |
| --- | --- | --- |
| 0–7 s | The original Coinbase market and estimated resolution block time of 10:35:41 UTC. | “Solana recorded NO. Coinbase traded at the $72.30 threshold that minute. If you held the resolution key, when would you sign?” |
| 7–15 s | The early proposal in the Guard. | “Try a rule that uses the close. This operator proposed NO with 19 seconds left. HOLD. The price could still change.” |
| 15–23 s | Select **Wrong side**. | “Now the minute is complete. It closed at $72.24. Proposing YES still gives HOLD.” |
| 23–30 s | Select **Ready proposal**. | “Propose NO and the Guard returns READY. You can give another operator the exact decision to replay.” |

These are talking points for a live walkthrough. The original third-party market did not specify a minute-close rule. The Guard rehearses a proposed policy on dated observations. A READY rehearsal creates an unsigned decision record and zero transaction instructions. [Start the walkthrough](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard)

If a reviewer asks about equality, switch to a different proposed threshold of $72.24. At the $72.24 close, an inclusive comparison supports YES. This fourth case is available interactively. Use the prospective proof below to check how the operator acted on a separate, predeclared rule. [Rehearse equality](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=equality)

## Show the signed public decision

At **15:22:53 UTC on December 6**, a signed Solana devnet creation bound the market to the **15:28 UTC Coinbase SOL-USD minute close, at or above $61.43**. An early proposal returned HOLD. The minute closed at **$61.85** on both Coinbase interfaces. A proposal for NO returned HOLD. The matching YES proposal returned READY. The operator signed that instruction and redeemed **9.510799 test mUSDC**. The five finalized transactions cover creation and funding, a purchase on each side, resolution and claim. One test wallet performed the run. [Replay the public settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Finalized redemption](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

## Show the earlier local experiment

Open the proof of the separate December 5 Coinbase market. GitHub recorded its address, creation signature and $56.69 rule at 22:50:34 UTC. The named 22:53 UTC minute closed at $56.47. Show HOLD while the observation was open, then the signed READY · NO instruction and the redemption of 10.086819 locally issued test tokens. The six signed transactions executed in LiteSVM. Select **Try a changed proposal**, then restore the recorded settlement. [Signed proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Published rule](https://github.com/XCapital/XCapital-Market-Integrity/blob/ae698410a0e60e78ab92527495f9574512096469/docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [GitHub workflow time](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

## Show what a second reviewer can check

1. **Replay the operator's decision.** Export the Guard decision JSON, then load it into the Guard's decision-file replay. Match the market, rule, chosen side, time and result. [Ready proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready)
2. **Inspect the original market.** Open the saved Coinbase review and read the market's recorded NO. An inclusive high of $72.30 gives YES under a touch rule. The $72.24 close gives NO under a close rule. The supplementary Coinbase tape puts eight $72.30 trades before the estimated resolution block time. The authority's governing tick remains unknown. Export the market receipt and replay it in the browser verifier. [Original review](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection) · [Market receipt verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/verify)
3. **Follow an actual signature.** Open the separate Bitcoin case. Two indexers counted 3,050 transactions against a rule of more than 3,000. Follow the fourth transaction on Solana devnet. It redeemed 9.510989 YES for 9.510989 test mUSDC. One test wallet performed this historical demonstration. [Signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Reproduce the archived evidence

From the repository root, install the locked dependencies with `npm ci`. The first four commands replay archived material locally. The final command makes fresh, read-only requests for the Bitcoin lifecycle.

```sh
npm run verify:guard -- public/evidence/xci2-lifecycle.json
node scripts/verify-trade-tape.mjs
npm run verify -- public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json
npm run verify:lifecycle
npm run verify:lifecycle -- --live
```

[Product video and captions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical video and captions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Source and release manifest](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
