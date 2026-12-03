// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {SofadiveGifts, IAgentIdRegistry} from "../src/SofadiveGifts.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

/// Runs against BNB Smart Chain mainnet state with the real SPACE ID Agent ID registry.
/// BSC_RPC_URL=<archive rpc> forge test --match-contract Fork -vv
contract SofadiveGiftsForkTest is Test {
    IAgentIdRegistry constant REGISTRY = IAgentIdRegistry(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);
    address constant USDT = 0x55d398326f99059fF775485246999027B3197955;
    address constant MATT = 0x7ce583167c54Cf70e52dcfc6037594b2db5d5516; // matt1263
    SofadiveGifts gifts;
    address alice; // real holder of the "alice" Agent ID
    bool live;

    function setUp() public {
        string memory rpc = vm.envOr("BSC_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        uint256 blockNo = vm.envOr("BSC_FORK_BLOCK", uint256(0));
        if (blockNo == 0) vm.createSelectFork(rpc);
        else vm.createSelectFork(rpc, blockNo);
        live = true;
        gifts = new SofadiveGifts(REGISTRY);
        alice = REGISTRY.ownerOfHandle("alice");
    }

    function test_fork_registryResolvesMatt() public view {
        if (!live) return;
        assertEq(REGISTRY.handleOf(MATT), "matt1263");
        assertEq(REGISTRY.ownerOfHandle("matt1263"), MATT);
        assertTrue(alice != address(0));
    }

    function test_fork_bnbGift_matt_to_alice() public {
        if (!live) return;
        vm.deal(MATT, 1 ether);
        vm.prank(MATT);
        uint256 id = gifts.giftToHandle{value: 0.01 ether}("alice", address(0), 0.01 ether, 7 days, "gm from the sofa");
        SofadiveGifts.Gift memory g = gifts.getGift(id);
        assertEq(g.fromHandle, "matt1263");
        assertEq(g.toHandle, "alice");

        uint256 before = alice.balance;
        vm.prank(alice);
        gifts.claim(id);
        assertEq(alice.balance - before, 0.01 ether);
        assertEq(gifts.getGift(id).claimerHandle, "alice");
    }

    function test_fork_usdtGift_alice_to_matt_exactApproval() public {
        if (!live) return;
        deal(USDT, alice, 5e18);
        vm.startPrank(alice);
        IERC20(USDT).approve(address(gifts), 5e18);
        uint256 id = gifts.giftToHandle("matt1263", USDT, 5e18, 1 days, "");
        vm.stopPrank();
        uint256 before = IERC20(USDT).balanceOf(MATT);
        vm.prank(MATT);
        gifts.claim(id);
        assertEq(IERC20(USDT).balanceOf(MATT) - before, 5e18);
    }

    function test_fork_strangerCannotGiftOrClaim() public {
        if (!live) return;
        address stranger = makeAddr("stranger-no-agent-id");
        vm.deal(stranger, 1 ether);
        vm.prank(stranger);
        vm.expectRevert(SofadiveGifts.NoAgentId.selector);
        gifts.giftToHandle{value: 1}("matt1263", address(0), 1, 1 days, "");

        vm.deal(MATT, 1 ether);
        vm.prank(MATT);
        uint256 id = gifts.giftToHandle{value: 1}("alice", address(0), 1, 1 days, "");
        vm.prank(stranger);
        vm.expectRevert(SofadiveGifts.NotRecipient.selector);
        gifts.claim(id);
    }
}
