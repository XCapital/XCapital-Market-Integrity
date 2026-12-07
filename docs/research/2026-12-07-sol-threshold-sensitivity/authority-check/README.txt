Authority cross-check for the XCapital v11.4.0 registry

Run with Python 3.10+ and the unchanged registry supplied in the research bundle.

    python verify_authority.py PATH/TO/directory-release.json

The four files in raw/ are unmodified JSON-RPC responses. Only https://api.devnet.solana.com was queried. The first request was getGenesisHash with no parameters. The other three were getMultipleAccounts. Each supplied a consecutive batch of the exact-matching, ASCII-address-sorted frozen registry, with options {"commitment":"finalized","encoding":"base64","minContextSlot":529702985}. Batch sizes were 90, 90, and 83. The reads completed on 7 December 2026 at approximately 16:52 UTC. The authority field was observed after the frozen 5 December registry. The 263 records share a single authority public key at the later, explicitly listed slots. A public key alone does not establish a natural person's identity, user count, or authorship of any external terms.

Tagged registry source
https://raw.githubusercontent.com/XCapital/XCapital-Market-Integrity/v11.4.0/src/directory-release.json

Tagged layout and PDA implementation
https://github.com/XCapital/XCapital-Market-Integrity/blob/v11.4.0/src/chain.js#L87-L98
https://github.com/XCapital/XCapital-Market-Integrity/blob/v11.4.0/src/chain.js#L242-L257

The verifier authenticates archive bytes with fixed SHA-256 digests and derives the market address using the on-chain market ID and bump. It checks the program owner and 443-byte Anchor Market layout, the discriminator at bytes [0,8), the 32-byte authority public key [8,40), little-endian market ID [40,48), signed start/end times [176,184)/[184,192), stored bump at 314, and NUL-padded title [315,379). It compares addresses, titles and start/end timestamps against the frozen release. The original slot did not include authorities. These RPC responses are node observations, not Merkle inclusion proofs. The verifier performs no network reads or writes.
