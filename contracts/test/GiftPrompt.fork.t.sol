// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {SofadiveGifts, IAgentIdRegistry} from "../src/SofadiveGifts.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function allowance(address, address) external view returns (uint256);
}

/// Dry-run of the copy-paste Agentic Wallet prompt against the live GiftBox, using the exact
/// `approve` and `giftToHandle` calldata the site puts in the prompt. Fork only; no mainnet send.
contract GiftPromptForkTest is Test {
    IAgentIdRegistry constant REGISTRY = IAgentIdRegistry(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);
    address constant USDT = 0x55d398326f99059fF775485246999027B3197955;
    address constant GIFTBOX = 0x694294dB9884f1c17579d7c01E94B515fBBa0f30;
    address constant MATT = 0x7ce583167c54Cf70e52dcfc6037594b2db5d5516;

    function test_fork_promptCalldata_usdtAndBnb_onLiveGiftBox() public {
        string memory rpc = vm.envOr("BSC_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);

        string memory json = vm.readFile("test/gift-prompt-fixture.json");
        bytes memory approveData = vm.parseJsonBytes(json, ".usdtApprove");
        bytes memory usdtGift = vm.parseJsonBytes(json, ".usdtGift");
        bytes memory bnbGift = vm.parseJsonBytes(json, ".bnbGift");
        uint256 bnbValue = vm.parseJsonUint(json, ".bnbValue");

        require(GIFTBOX.code.length > 0, "GiftBox not on this fork");
        address alice = REGISTRY.ownerOfHandle("alice");
        require(alice != address(0), "alice missing");
        assertEq(REGISTRY.handleOf(MATT), "matt1263");

        uint256 before = SofadiveGifts(payable(GIFTBOX)).giftCount();

        deal(USDT, MATT, 2e18);
        vm.startPrank(MATT);
        (bool okApprove,) = USDT.call(approveData);
        assertTrue(okApprove, "approve reverted");
        assertEq(IERC20(USDT).allowance(MATT, GIFTBOX), 1e18, "approval must be exact, not unlimited");
        (bool okUsdt,) = GIFTBOX.call(usdtGift);
        assertTrue(okUsdt, "USDT giftToHandle reverted");
        vm.stopPrank();

        uint256 id = SofadiveGifts(payable(GIFTBOX)).giftCount();
        assertEq(id, before + 1);
        SofadiveGifts.Gift memory g = SofadiveGifts(payable(GIFTBOX)).getGift(id);
        assertEq(g.fromHandle, "matt1263");
        assertEq(g.toHandle, "alice");
        assertEq(g.token, USDT);
        assertEq(g.amount, 1e18);
        assertEq(g.message, "A gift from your sofa.");
        assertEq(uint256(g.status), 1); // Open
        emit log_named_uint("usdt gift id", id);

        vm.deal(MATT, 1 ether);
        vm.prank(MATT);
        (bool okBnb,) = GIFTBOX.call{value: bnbValue}(bnbGift);
        assertTrue(okBnb, "BNB giftToHandle reverted");
        SofadiveGifts.Gift memory g2 = SofadiveGifts(payable(GIFTBOX)).getGift(id + 1);
        assertEq(g2.toHandle, "alice");
        assertEq(g2.token, address(0));
        assertEq(g2.amount, bnbValue);
        emit log_named_uint("bnb gift id", id + 1);
    }
}
