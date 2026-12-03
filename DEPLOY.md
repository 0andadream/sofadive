# Deploying GiftBox

One transaction, from your own wallet, on BNB Chain mainnet (chain 56). Nobody else signs for you, and the site never sees a key or seed.

| | |
| --- | --- |
| Contract | `SofadiveGifts` ([source](contracts/src/SofadiveGifts.sol)) |
| Owner powers | None. No owner, admin, fee, pause or upgrade |
| Constructor | `registry = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` (SPACE ID Agent ID) |
| Route | Call Arachnid's CREATE2 deployer `0x4e59b44847b379578588920cA78FbF26c0B4956C` with `salt ++ initCode` |
| Salt | `keccak256("sofadive.gifts.v1")` = `0x000c56f9b5c054d76d48fd28b8732c1a20c1cbec99d70007840c54c83dbe3d63` |
| Address | `0x694294dB9884f1c17579d7c01E94B515fBBa0f30` (fixed, whoever sends it) |
| Gas | 1,761,987 used in the fork test. At 0.05 gwei that is about 0.000088 BNB |

The fork test `contracts/test/DeployCreate2.fork.t.sol` sends this exact transaction from `0x7ce5…5516` on a copy of mainnet and checks the address, the registry and `giftCount() == 0`.

## Before you start

`0x7ce583167c54Cf70e52dcfc6037594b2db5d5516` held 0.000112 BNB on 2026-12-03. The deploy costs about 0.000088 BNB, so it fits, but a wallet that adds a gas buffer may refuse. **Top up about 0.001 BNB first.**

## Route A: Agentic Wallet

1. Turn on Developer Mode: Binance App → Agentic Wallet → Settings.
2. Open [sofadive.up.railway.app/deploy](https://sofadive.up.railway.app/deploy) and tap **Copy agent prompt**. It contains:

   ```
   baw contract-call preview --binanceChainId 56 --from 0x7ce583167c54Cf70e52dcfc6037594b2db5d5516 --to 0x4e59b44847b379578588920cA78FbF26c0B4956C --value 0 --inputData <salt ++ initCode> --json
   ```

   The full `--inputData` (8,010 bytes) is on the page. It is `deployCalldata` in `src/lib/gifts.ts`.
3. Paste it to your agent. Read the preview: the target is the CREATE2 deployer, the value is 0, and there is no token approval.
4. Reply "confirm". The agent runs `baw contract-call execute --requestId <id> --json` and returns the transaction hash.

## Route B: browser wallet

1. Open [/deploy](https://sofadive.up.railway.app/deploy) in a browser with MetaMask, Rabby, OKX or the Binance Wallet extension.
2. Connect, type `DEPLOY`, tap **Deploy GiftBox**, and confirm in the wallet.

Because the contract has no owner, the deploying wallet gets no special rights. Either route gives the same address.

## After it lands

1. Check [BscScan](https://bscscan.com/address/0x694294dB9884f1c17579d7c01E94B515fBBa0f30). The /deploy page also flips to **Deployed**.
2. On Railway (`sofadive` service), set these and redeploy:

   ```
   NEXT_PUBLIC_GIFTS_ADDRESS=0x694294dB9884f1c17579d7c01E94B515fBBa0f30
   NEXT_PUBLIC_GIFTS_DEPLOY_BLOCK=<block of the deploy tx>
   ```

   `NEXT_PUBLIC_` values are baked in at build time, so a redeploy is required.

## Verify on BscScan

1. [Verify & Publish](https://bscscan.com/verifyContract?a=0x694294dB9884f1c17579d7c01E94B515fBBa0f30).
2. Compiler type: **Solidity (Standard-Json-Input)**. Compiler: **v0.8.24+commit.e11b9ed9**. License: **MIT**.
3. Upload [`contracts/verify/standard-input.json`](contracts/verify/standard-input.json). It is also served at `/verify/SofadiveGifts.standard-input.json`. It sets optimizer 200 runs, `viaIR: true`, EVM `shanghai`.
4. Constructor arguments (ABI-encoded, no 0x):

   ```
   00000000000000000000000060b9262456de011f7d15a54cdd8c48baaa8b022f
   ```

   Same as `cast abi-encode "constructor(address)" 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`.
