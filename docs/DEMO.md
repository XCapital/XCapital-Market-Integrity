# Two-minute demonstration

Start on [Market lifecycle](https://xcapital-market-integrity.skyguyeth.chatgpt.site/lifecycle). Open the claim transaction and show the winning token burn and mUSDC payout. Select **Inspect the live market** to verify its rule against both Bitcoin sources. This market used one operator and a historical outcome; its purpose is to demonstrate settlement from end to end.

Open the workbench. The queue searches the full binary market directory. Read the observation time and finalized slot above it. “Live · browser RPC” means the visitor obtained the directory directly from the official Solana devnet endpoint. A captured directory shows its own observation time. Use **Supported outcome rules** to narrow it to questions with an implemented adapter. Use the comparison link in either featured report to switch directly between cases. Keep the **Market queue**, the selected account and its evidence visible. The viewer can open each record by pasting its full address into **Find name or address** and pressing Enter. **Copy link** preserves that selection.

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:15 | Open the $100 market below. Point to the recorded side and finalized slot. | “The authority settled this market NO. A customer asks whether the price supports the payout. Here is the original pm-AMM account.” |
| 0:15–0:45 | Open the Coinbase evidence for 10:47 UTC. Show the previous close, low and high. Open the source response. | “SOL needed to reach $100. The previous minute closed at $72.23. Every trade in the named minute was between $72.20 and $72.23. At this resolution, the venue data supports NO. Coinbase Exchange and Advanced Trade are two interfaces to the same venue.” |
| 0:45–1:10 | Open the $72.30 market. Point out the recorded NO and the inconclusive evidence. | “At 10:35 the previous close was $72.29 and the range was $72.23 to exactly $72.30. Equality counts as YES. Some trades met the threshold and others fell short. Without the creator's precise tick policy, we leave this one open for review.” |
| 1:10–1:35 | Open **Rulebook**. Leave height 840000 and threshold 3000. Select **Check evidence**. Open a block record. | “A creator can preflight an exact condition. This block has 3,050 transactions, including its coinbase transaction. Both explorers report the same block hash and count. The rule says strictly more than 3,000, so it evaluates to YES. This screen replays Bitcoin evidence for a proposed rule.” |
| 1:35–2:00 | Return to the $100 audit. Select **Export JSON**. Open **Audit receipt**, then the **Project source** link in the footer. | “A reviewer gets the account address, slot, source readings and decision. The checksum detects changes to the exported fields. A fresh replay queries the chain and the evidence providers again. The reviewer never needs a signing key.” |

## Records for the walkthrough

- **$100 at 10:47 UTC, 2 December 2026.** Enter `EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw`. [Solana account](https://explorer.solana.com/address/EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw?cluster=devnet) · [Coinbase Exchange candles](https://api.exchange.coinbase.com/products/SOL-USD/candles?start=2026-12-02T10:46:00Z&end=2026-12-02T10:48:00Z&granularity=60) · [Coinbase Advanced Trade candles](https://api.coinbase.com/api/v3/brokerage/market/products/SOL-USD/candles?start=1796208360&end=1796208480&granularity=ONE_MINUTE)
- **$72.30 at 10:35 UTC, 2 December 2026.** Enter `8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ`. [Solana account](https://explorer.solana.com/address/8mpnm6czUXK5onmAoV2tuzTqETc8QFcUqZyUoHBuq3dJ?cluster=devnet) · [Coinbase Exchange candles](https://api.exchange.coinbase.com/products/SOL-USD/candles?start=2026-12-02T10:34:00Z&end=2026-12-02T10:36:00Z&granularity=60) · [Coinbase Advanced Trade candles](https://api.coinbase.com/api/v3/brokerage/market/products/SOL-USD/candles?start=1796207640&end=1796207760&granularity=ONE_MINUTE)
- **Bitcoin block 840000.** The rule under review is `XCI1:BTC:840000:TXS>3000`. Changing the threshold to 3050 evaluates to NO because equality falls below the requirement of *strictly more than*. This historical preflight has no pm-AMM account or recorded payout of its own. [mempool.space block data](https://mempool.space/api/block/0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5) · [Blockstream block data](https://blockstream.info/api/block/0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5)

## Reproduce the receipt

From an installed checkout, use the actual path of the downloaded receipt. For the default browser filename in the current directory:

```sh
npm run verify -- ./xcapital-EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw.json
npm run verify -- ./xcapital-EhWN1Q3RqHmMG2sWtJYFUTPckbs8Xx6nMQpQEcfVWyTw.json --live
```

Read the observation label before presenting. When the workbench displays **Captured audit**, give its timestamp and describe it as a saved observation. A live provider error or a disagreement is a valid result to show. The checksum is unsigned and anyone can recompute it; a second reviewer should use the source links and live replay to establish provenance.
