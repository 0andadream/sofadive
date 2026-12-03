# Sofadive

**Dive into your wallet's sofa. Find what's stuck down the cushions.**

Sofadive is an agent for your own BNB Chain wallet. It finds rewards you never claimed, scores every approval that can still spend your tokens, bundles your dust into one swap, turns your on-chain habits into a card, and sends gifts to any Agent ID by its `.ai` name. It prepares each transaction. You confirm every one in your own wallet.

Live site: [https://sofadive.up.railway.app](https://sofadive.up.railway.app)

- `/` is the landing page.
- `/scan` connects your wallet and runs the scan. `/scan?demo=1` is a read-only scan of the builder's own wallet, `matt1263.ai`.
- `/deploy` is the one-time GiftBox contract deploy, from the deployer's own wallet.
- `/gift` is a copy-paste prompt for a Binance Agentic Wallet: fill in a friend's `.ai` name, token and amount, copy, and the agent gifts through GiftBox. `/gift/<id>` and `/l/<id>#k=…` are the claim pages.
- `/m/<card>` is a shared Trade Mirror card.

Built for the Binance Wallet × BNB Chain **Agent ID Hackathon** (submissions close 2026-12-09 08:00 UTC, 09:00 WAT). Track: Innovation. The Agent ID is the login, the gate on every action, the name on every gift, and the identity on every receipt.

## Screens

| Landing | Live demo scan with the agent | Trade Mirror |
| --- | --- | --- |
| ![Landing](docs/landing.png) | ![gm matt1263.ai with the agent chat](docs/scan-agent-chat.png) | ![Trade Mirror](docs/scan-mirror.png) |

| Mobile | Share card | GiftBox deploy |
| --- | --- | --- |
| ![Mobile scan](docs/m-scan-found.png) | ![Mirror share card](docs/mirror-card.png) | ![Deploy page](docs/deploy.png) |

Screenshots are of the live site on 2026-12-03, reading `matt1263.ai`'s wallet in read-only demo mode.

## Quickstart

Node.js 22. [Foundry](https://getfoundry.sh) only if you want the contract tests.

```bash
npm install
npm run test:lib
npm run build && npm start
```

`npm run test:lib` checks the sign-in signature round trip (browser form and the Agentic Wallet `r||s` + recovery form), handle normalisation, approval scoring, the `baw approvals list` and `baw wallet tx-history` parsers, share-card packing, and that the agent prompt demands a separate "confirm" for each step.

```bash
git submodule update --init
npm run test:contracts
BSC_RPC_URL=https://bsc.api.pocket.network npm run test:contracts
```

The first run is 14 unit tests. With `BSC_RPC_URL` set, 8 more run against BNB Chain mainnet state:

- `SofadiveGifts.fork.t.sol`: the real SPACE ID Agent ID registry resolves `matt1263` to `0x7ce5…5516`. `matt1263.ai` gifts BNB to `alice.ai`, `alice.ai` gifts USDT back with an exact approval, and a wallet with no Agent ID can neither gift nor claim.
- `DustBundle.fork.t.sol`: CAKE and XVS swap to USDT in one PancakeSwap Smart Router `multicall` with exact approvals. The BNB variant swaps into the router and unwraps once. A minimum-out above the quote reverts.
- `DeployCreate2.fork.t.sol`: the exact `/deploy` transaction, sent from Matt's wallet to the public CREATE2 deployer, lands the contract at `0x694294dB9884f1c17579d7c01E94B515fBBa0f30`.

Nothing in these commands spends funds. Fork tests run on a local copy of mainnet state.

## What a judge runs

1. Open [/scan?demo=1](https://sofadive.up.railway.app/scan?demo=1). It reads `matt1263.ai`'s wallet live and says **gm matt1263.ai**. Action buttons are off in the demo.
2. Go through the tabs: Lost coins, Approvals, Dust, Mirror, GiftBox. Open **Ask Sofadive** and tap "scan my wallet".
3. Connect your own wallet on [/scan](https://sofadive.up.railway.app/scan) with a browser wallet, or with a Binance Agentic Wallet in the **Agentic Wallet** tab. Sign the free, read-only sign-in message.
4. With an Agent ID on that wallet, any claim, revoke, dust swap or gift opens in your wallet, or as a `baw contract-call preview` for your agent, before anything is sent.
5. In GiftBox, type `alice.ai`. The site says the name exists and never shows the wallet behind it.
6. Open [/deploy](https://sofadive.up.railway.app/deploy) to see the contract's predicted address, the gas cost and the BscScan inputs.

## The problem

Wallets leak value and safety quietly. A farm reward nobody harvested, an unlimited approval to a router used once, eleven tokens worth forty cents each, an airdrop that is really a phishing lure. Every fix is a transaction, and every transaction is a place to make a mistake. Agents can help, but an agent that can sign for you can also sign the wrong thing.

> Sofadive reads, explains and prepares. Your wallet signs. Nothing is sent that you didn't confirm.

## What Sofadive does

| Feature | What it reads | What it prepares |
| --- | --- | --- |
| Lost coins | PancakeSwap MasterChef v2 `pendingCake` on every farm (188 on 2026-12-03), MasterChef v3 `pendingCake` per staked position, v3 LP fees by simulating `collect`, Venus `venusAccrued` | `deposit(pid, 0)` harvest, `harvest(tokenId, you)`, `collect(...)`, `claimVenus(you)` |
| Arrived without a buy | Binance Wallet's public holdings index (`boughtFlag = 0`) | Nothing. These are flagged as possible spam bait and never auto-claimed or auto-sold |
| Approval Sweeper | `allowance(you, spender)` for every token you hold against 24 known BNB Chain spenders, plus your full `baw approvals list` output when you paste it | `approve(spender, 0)` for each, one at a time |
| Dust Collector | Tokens worth $0.02 to $10 (you choose), quoted on PancakeSwap v2 direct and through WBNB or USDT | Exact-amount approvals to the Smart Router, then one `multicall` of swaps with a minimum-out at your slippage |
| Trade Mirror | Holdings, nonce, first active block (binary search over an archive node), the Agent ID claim block, and `baw wallet tx-history` if you paste it | A share card drawn only from what's in its URL |
| GiftBox | The Agent ID registry, inside the contract | `giftToHandle`, `giftByLink`, `claim`, `claimWithLink`, `refund` |

Approval risk is 0 to 100. An unknown spender starts at 40, a launchpad at 22, a known protocol at 8. Unlimited adds 28. A spender with no contract code adds 40. Dollars within reach add up to 20. A Binance Wallet `riskyLevel` of `high` lifts it to at least 75. 65 or more is high, 38 or more is medium.

A dust token is skipped when its best quote is more than 25% under its market value. The swap carries a risk warning you have to tick before the button unlocks.

## Agent ID

Agent ID is a soulbound `.ai` name from SPACE ID on BNB Chain. The registry at [`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`](https://bscscan.com/address/0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F) exposes `handleOf(address)` and `ownerOfHandle(string)`.

- **Greeting.** The scan reads `handleOf(you)` and says `gm <handle>.ai`.
- **Gate.** Every action button is off until the signed-in wallet holds an Agent ID. The GiftBox contract enforces the same rule for sending: `giftToHandle` and `giftByLink` revert with `NoAgentId` if `handleOf(msg.sender)` is empty.
- **Addressing.** `giftToHandle("alice", …)` checks `ownerOfHandle("alice") != 0` on-chain and stores the handle, not an address. `claim(id)` pays only the wallet whose `handleOf` is `alice` at claim time. Agent IDs are soulbound, so that is always the same wallet.
- **Receipts.** `GiftCreated` carries `fromHandle` and `toHandle` and indexes both hashes. `GiftClaimed` carries `fromHandle` and `claimerHandle`. Each gift stores all three.
- **No lookups.** `/api/handle/<name>` answers exists or doesn't. Sofadive never shows the wallet behind someone else's name.

## Wallets

| Wallet | Sign-in | Transactions |
| --- | --- | --- |
| Browser wallet (MetaMask, Rabby, OKX, Binance Wallet extension or in-app browser) | EIP-712 `SignIn` through wagmi `injected` | Each one opens in the wallet |
| WalletConnect | Same, when `NEXT_PUBLIC_WC_PROJECT_ID` is set | Same |
| Binance Agentic Wallet (`baw` CLI) | `baw sign-message preview --signType EIP712 …`, then `execute`. You paste the output | Sofadive shows `baw contract-call preview …` for each step and a prompt telling the agent to preview, show the risks, and wait for "confirm" before `execute` |

The Agentic Wallet has no dApp connector, so agent mode works through its own CLI. Developer Mode has to be on (Binance App → Agentic Wallet → Settings). It lasts 7 days and has a balance cap.

The sign-in is a free signature. It can't move funds and it is valid for 24 hours. The browser keeps it for that tab only. The server checks it on each request and stores nothing. There is no QR or pairing-code login, and no server session that can transact.

## GiftBox contract

[`contracts/src/SofadiveGifts.sol`](contracts/src/SofadiveGifts.sol), Solidity 0.8.24, MIT.

**Owner powers: none.** No owner, admin, fee, pause, upgrade or allowlist. The constructor takes the registry address and nothing else.

- A gift holds BNB (`token = 0`) or an ERC-20. The amount stored is what the contract actually received, so fee-on-transfer tokens can't overpay a claim.
- Gifts expire after 1 to 365 days. After expiry the sender can `refund`. Until a refund happens, the recipient can still claim.
- A claim link is a gift locked to a one-time key's address. The key is made in the sender's browser and travels only in the link's `#fragment`, which browsers don't send to servers. To claim, the key signs `claimDigest(id, to)`, which is bound to the chain, the contract, the gift and the destination, so a watcher can't redirect it. High-`s` signatures are rejected.
- Notes are capped at 280 bytes and are public on-chain.
- `nonReentrant` on every state change. ERC-20 calls tolerate tokens that return nothing.

Deploy is one transaction to Arachnid's CREATE2 deployer [`0x4e59…956C`](https://bscscan.com/address/0x4e59b44847b379578588920cA78FbF26c0B4956C) with salt `keccak256("sofadive.gifts.v1")`. The address is fixed at `0x694294dB9884f1c17579d7c01E94B515fBBa0f30` whoever sends it. That matters because the Agentic Wallet's `contract-call` needs a `--to` and can't send a bare contract creation. Steps are in [DEPLOY.md](DEPLOY.md).

## Architecture

```mermaid
flowchart TB
    User["Your wallet: browser or Agentic Wallet"] -->|EIP-712 sign-in| Scan["/api/scan"]
    Scan --> Holdings["Binance Wallet holdings index + on-chain balances"]
    Scan --> Rewards["MasterChef v2/v3, v3 fees, Venus"]
    Scan --> Approvals["allowance multicall + pasted baw approvals"]
    Scan --> Dust["PancakeSwap v2 quotes"]
    Scan --> Mirror["nonce, archive binary search, Agent ID API"]
    Scan --> Prepared["Prepared transactions"]
    Prepared -->|you confirm| User
    User --> Gifts["SofadiveGifts"]
    Gifts --> Registry["Agent ID registry"]
```

| Piece | What it does | Where |
| --- | --- | --- |
| Sign-in | EIP-712 `SignIn`, `baw` payload, signature normalisation, verification | `src/lib/auth.ts`, `src/lib/server-auth.ts` |
| Holdings | Binance Wallet's public position index merged with multicall balances | `src/lib/scan/holdings.ts` |
| Lost coins | Pending rewards and their claim calldata | `src/lib/scan/rewards.ts` |
| Approvals | Allowance scan, risk score, `baw` parser, revoke calldata | `src/lib/scan/approvals.ts` |
| Dust | Quotes and the Smart Router bundle | `src/lib/scan/dust.ts` |
| Mirror | Archetype, traits, `baw` history parser | `src/lib/scan/mirror.ts` |
| Transactions | Wallet runner, `baw` commands, agent prompt | `src/components/TxRunner.tsx`, `src/lib/txs.ts` |
| Agent chat | "scan my wallet" and friends, read-only | `src/components/AgentChat.tsx` |
| GiftBox | Contract, ABI, CREATE2 data, claim pages | `contracts/`, `src/lib/gifts*.ts`, `src/components/Gift*.tsx` |

RPC is a viem fallback over `BSC_RPC_URL` (optional), `bsc-dataseed.bnbchain.org`, publicnode, defibit and Pocket. Wallet age uses Pocket's archive node.

## Limits

- **No airdrop distributor scan.** Merkle airdrops need a per-campaign proof list. Sofadive flags tokens that arrived without a buy instead.
- **Approvals to unknown spenders** need an event-log history that no free BNB Chain endpoint serves for one wallet. On-chain, Sofadive checks 24 known spenders. Agentic Wallet users can paste `baw approvals list` to see every spender. Browser-wallet users see the known ones.
- **Trade history** comes from `baw wallet tx-history` when pasted. Without it the Mirror uses holdings, nonce and wallet age.
- **WalletConnect** shows only when `NEXT_PUBLIC_WC_PROJECT_ID` is set. It isn't set on the live site, so mobile users open the site in their wallet app's browser.
- **GiftBox** stays in preview until the contract is deployed and `NEXT_PUBLIC_GIFTS_ADDRESS` is set.
- **Claim links** can be claimed by a wallet without an Agent ID, so people with no name yet can receive. If they have one, it's recorded on the receipt.
- Quotes are PancakeSwap v2 pools only. A v3-only token shows as "no route".

## Safety

- Only the signed-in wallet is scanned. The demo is an allowlist of one address, the builder's own (`PREVIEW_ADDRESSES`).
- Every transaction is confirmed in the user's wallet, one at a time. Agent prompts require a preview and a separate "confirm" per step and say never to batch.
- No unlimited approvals. Dust and USDT gifts approve the exact amount.
- Swaps show the quote, the minimum and a risk warning that has to be ticked.
- Sofadive makes no yield or passive-income claims. It finds what is already yours.
- Independent project. No affiliation with Binance or BNB Chain.

## License

MIT
