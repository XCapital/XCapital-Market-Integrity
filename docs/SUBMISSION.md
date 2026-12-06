# Settlement Guard for Solana prediction markets

A Solana devnet market recorded NO. Its resolution block has an estimated time of 10:35:41 UTC. The Coinbase minute touched the $72.30 threshold, then closed at $72.24. An operator reviewing that payout needs to know which observation the published rule selected and when it became available. A holder’s remaining 4.627804 YES tokens were subsequently burned for zero test mUSDC. [See the position and its settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#original-position)

## Verify the December 6 public settlement

At **15:22:53 UTC on December 6**, a signed Solana devnet creation bound the market to the **15:28 UTC Coinbase SOL-USD minute close, at or above $61.43**. An early proposal returned HOLD. The minute closed at **$61.85** on both Coinbase interfaces. A proposal for NO returned HOLD. The matching YES proposal returned READY. The operator signed that instruction and redeemed **9.510799 test mUSDC**. The five finalized transactions cover creation and funding, a purchase on each side, resolution and claim. One test wallet performed the run. [Replay the public settlement](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof) · [Signed creation](https://explorer.solana.com/tx/3R8rBiFXAq7QBZhHnfcGoPq5BFCgHecb46MFzQvHp3svR9CQMF4eniQ7KY9XPDpyWqcKVK2yLp2k3E5L5CHAkXN3?cluster=devnet) · [Finalized redemption](https://explorer.solana.com/tx/4vndPRUkYz44TF2LpEg44DpWWFkcFgXwFHmRjtbZDwxciaH2U2tE2gkEoRauLraW1bUpkT7Ycn4Fs6yDWCzwcw4B?cluster=devnet)

## Try the decision

1. **Submit NO with 19 seconds remaining.** The proposed rule requires the minute close. The Guard returns **HOLD** while the observation window is open. [Early proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early)
2. **Submit YES after the minute.** The close was below the inclusive threshold. The Guard returns **HOLD** and explains the side mismatch. [Wrong side](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=wrong-side)
3. **Submit NO after the minute.** The Guard returns **READY · NO**. Export the decision JSON so another operator can replay it. [Ready proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready)

These three proposals are an unsigned rehearsal. The supplemental Coinbase tape places eight trades at $72.30 before the recorded resolution block-time estimate. The original market did not specify which trade would count. Applying the proposed close rule to historical data does not establish whether the recorded payout was correct. [Original Coinbase market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

An operator with an eligible devnet market can enter its address, authority public key and proposed side. The live check reads the exact rule from the market and can prepare an unsigned resolution instruction after all checks pass. The authority signs separately. [Check a live proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live)

## Inspect the earlier signed evidence

On December 5 we published a market address, creation signature and a rule for a future Coinbase minute. GitHub recorded the matching workflow at 22:50:34 UTC. The rule required the 22:53 UTC SOL-USD minute to close at or above $56.69. The Guard returned HOLD while the window was open. The completed minute closed at $56.47 on both Coinbase interfaces. The authority signed the Guard’s READY · NO instruction and redeemed 10.086819 locally issued test tokens. All six signed transactions ran in LiteSVM using hash-checked copies of the public devnet programs. A reviewer can replay the signed instruction or test a changed proposal. [Open the proof](https://xcapital-market-integrity.skyguyeth.chatgpt.site/proof?case=local) · [Original commitment](https://github.com/XCapital/XCapital-Market-Integrity/blob/ae698410a0e60e78ab92527495f9574512096469/docs/evidence/XCI2-PRECOMMIT-20261205-2253Z.json) · [GitHub timestamp](https://github.com/XCapital/XCapital-Market-Integrity/actions/runs/47579134954)

On a separate **public Solana devnet** Bitcoin market, block 840,000 contained 3,050 transactions against a threshold of more than 3,000. One operator's test wallet funded the market, bought YES, resolved it after expiry and redeemed 9.510989 test mUSDC. The four finalized devnet transactions are public. The operator used a known historical result. [Signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Competition materials

[Submission text and links](APPLICATION.md) · [Product pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical demonstration](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Source and verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
