# Security policy

Security fixes target the latest published release. Include its tag or public source commit when reporting a problem.

## Reporting privately

Use **Report a vulnerability** on the repository’s Security tab when GitHub offers it. If that option is unavailable, open an issue asking the maintainer for a private reporting channel. Keep technical details, credentials and personal information out of public issues. [GitHub Security](https://github.com/XCapital/XCapital-Market-Integrity/security)

A useful report identifies the affected release, route or verifier, the expected behavior and the effect on a reviewer. A public devnet market address or a redacted receipt digest can identify the observation.

## What the public service trusts

The web application is read-only. Solana RPC supplies finalized account state and execution metadata. Bitcoin indexers and the two public Coinbase interfaces supply the supported external observations. The interfaces belong to one trading venue. A receipt hash detects modifications. Source replay provides the separate provenance check.

No signer is needed for review, testing or replay. The development lifecycle utility is separate from the deployed site. The verification job has read-only repository permissions and replays existing evidence offline. A separate release job can attach files to an existing GitHub Release after the published ZIP matches the build of its tag. Only an authorized repository dispatch runs that job. [Technical verification](docs/AUDIT.md)
