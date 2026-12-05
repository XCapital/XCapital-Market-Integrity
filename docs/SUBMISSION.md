# Settlement Guard for Solana prediction markets

A Solana market recorded NO. Its resolution block has an estimated time of 10:35:41 UTC. The Coinbase minute touched the $72.30 threshold, then closed at $72.24. An operator reviewing that payout needs to know which observation the published rule selected and when it became available.

## Try the decision

1. **Submit NO with 19 seconds remaining.** The proposed rule requires the minute close. The Guard returns **HOLD** while the observation window is open. [Early proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=early)
2. **Submit YES after the minute.** The close was below the inclusive threshold. The Guard returns **HOLD** and explains the side mismatch. [Wrong side](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=wrong-side)
3. **Submit NO after the minute.** The Guard returns **READY · NO**. Export the decision JSON so another operator can replay it. [Ready proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard?scenario=ready)

These three proposals are an unsigned rehearsal. The supplemental Coinbase tape places eight trades at $72.30 before the recorded resolution block-time estimate. The original market did not specify which trade would count. Applying the proposed close rule to historical data does not establish whether the recorded payout was correct. [Original Coinbase market](https://xcapital-market-integrity.skyguyeth.chatgpt.site/?market=8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ&mode=captured#inspection)

An operator with an eligible devnet market can enter its address, authority public key and proposed side. The live check reads the exact rule from the market and can prepare an unsigned resolution instruction after all checks pass. The authority signs separately. This release's signed example is the Bitcoin market below. [Check a live proposal](https://xcapital-market-integrity.skyguyeth.chatgpt.site/guard#live)

## Inspect the signed evidence

On a separate Bitcoin market, block 840,000 contained 3,050 transactions against a threshold of more than 3,000. One operator's test wallet funded the market, bought YES, resolved it after expiry and redeemed 9.510989 test mUSDC. The four finalized devnet transactions are public. The operator used a known historical result. [Signed payout](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle)

## Competition materials

[Submission text and links](APPLICATION.md) · [Product pitch](https://xcapital-market-integrity.skyguyeth.chatgpt.site/demo) · [Technical demonstration](https://xcapital-market-integrity.skyguyeth.chatgpt.site/technical) · [Source and verifier](https://xcapital-market-integrity.skyguyeth.chatgpt.site/source)
