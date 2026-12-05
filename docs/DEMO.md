# English demonstration scripts

## 35-second product introduction

| Time | On screen | Voiceover |
| --- | --- | --- |
| 0–7 s | Open the workbench on the owned Bitcoin market. Frame the recorded and reference outcomes. | “A trader asks why YES paid. I can check the settlement from its Solana address without connecting a wallet.” |
| 7–16 s | Open **Trace the winning payout**. Show the fourth Explorer link and redemption amount. | “Our pm-AMM market recorded YES. These four signed devnet transactions take it from funding to redemption of 9.510989 test mUSDC.” |
| 16–27 s | Open **Review the $72.30 decision**. Show the candle high and the recorded NO. | “This other market also settled, but the high touched its inclusive threshold. Which trade did the creator mean? The minute alone cannot tell us.” |
| 27–35 s | Select **Download review note**, then **Export JSON**. | “I send the authority that precise question. A second reviewer gets the sources, slot and receipt needed to reproduce my finding.” |

The published 52-second narrated recording shows the two registry counts, Bitcoin comparison, four transaction links, Coinbase threshold touch and both real file exports. The player includes English captions, a full transcript and downloadable media. [Watch the operator demonstration](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo)

## 105-second technical walkthrough

| Time | On screen | Voiceover |
| --- | --- | --- |
| 0–12 s | Open the workbench. Point to the mode, observation time, slot and account address. | “Support has a payout question. I start with its actual market address. This label tells me when the account was observed and whether I am reading a saved receipt.” |
| 12–30 s | Expand the owned market’s integrity checks. Show the two Bitcoin links. | “One finalized Solana read ties the market to the vault and both outcome mints. The on-chain name binds block 840,000 to a strict threshold of 3,000 transactions. Both indexers counted 3,050.” |
| 30–47 s | Open the lifecycle and the fourth transaction, then return. | “The same test wallet supplied liquidity and bought YES. After expiry the authority resolved YES. The last transaction burns 9.510989 YES and returns the same amount of test collateral. The historical block was known when this demonstration started.” |
| 47–71 s | Select **Review the $72.30 decision**. Point to the time, inclusive threshold and both source rows. | “This third-party market recorded NO. The minute ranged from 72 dollars and 23 cents to exactly 72 dollars and 30 cents. Equality qualifies. Both Coinbase interfaces describe one venue, and a minute candle cannot identify the intended tick.” |
| 71–86 s | Download the note and JSON from this saved report. Show their matching SHA-256. | “I can hand the resolution authority a specific request for the observation second or tick rule. The slot, sources and digest travel with the review. The JSON preserves the underlying evidence.” |
| 86–105 s | Show the source page and run the offline verification command below. Show **Run live audit** separately. | “Anyone can check the receipt locally, then request fresh readings. A live read has its own timestamp. If providers are unavailable, the saved observation retains its original date and the strict live check reports the outage.” |

From a public checkout after `npm ci`, run `npm run verify -- public/evidence/report-8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ.json`. To verify the original four signed transactions against devnet use `npm run verify:lifecycle -- --live`. Both are read-only.

[Open the workbench](https://xcapital-market-integrity.skyguyeth.chatgpt.site/) · [Four signed transactions](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle) · [Independent source checkout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)

## Filmed technical verification

The [technical video](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) shows four commands or groups of commands from the public tools. It has English narration, captions and a transcript.

1. Read the stored slots for create, trade, resolve and claim in `public/evidence/lifecycle.json`.
2. Run `npm run verify:lifecycle -- --live` to check the original four signatures and their payout against public sources.
3. Run `npm run verify -- public/evidence/report-8mp*.json` to replay the archived threshold-touch receipt. Compare the recorded NO with the minute range.
4. Remove only the digest from a disposable copy using `jq 'del(.digest)'` and verify the copy. The verifier exits with status 1. The source receipt remains usable.
