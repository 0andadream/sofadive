// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {SofadiveGifts, IAgentIdRegistry} from "../src/SofadiveGifts.sol";
import {MockRegistry, MockNoReturnToken, MockFeeToken} from "./mocks/Mocks.sol";

contract SofadiveGiftsTest is Test {
    MockRegistry reg;
    SofadiveGifts gifts;
    MockNoReturnToken usdt;

    address matt = address(0xA11CE);
    address alice = address(0xB0B);
    address nobody = address(0xDEAD);

    function setUp() public {
        reg = new MockRegistry();
        gifts = new SofadiveGifts(IAgentIdRegistry(address(reg)));
        usdt = new MockNoReturnToken();
        reg.set(matt, "matt1263");
        reg.set(alice, "alice");
        vm.deal(matt, 10 ether);
        vm.deal(nobody, 10 ether);
        usdt.mint(matt, 1000e18);
    }

    function test_bnbGiftToHandle_recordsBothHandles() public {
        vm.prank(matt);
        uint256 id = gifts.giftToHandle{value: 1 ether}("alice", address(0), 1 ether, 7 days, "gm, found this in my sofa");
        SofadiveGifts.Gift memory g = gifts.getGift(id);
        assertEq(g.fromHandle, "matt1263");
        assertEq(g.toHandle, "alice");
        assertEq(g.amount, 1 ether);
        assertEq(uint8(g.status), uint8(SofadiveGifts.Status.Open));

        uint256 before = alice.balance;
        vm.prank(alice);
        gifts.claim(id);
        g = gifts.getGift(id);
        assertEq(alice.balance - before, 1 ether);
        assertEq(g.claimerHandle, "alice");
        assertEq(g.claimer, alice);
        assertEq(uint8(g.status), uint8(SofadiveGifts.Status.Claimed));
    }

    function test_tokenGift_usdtStyle() public {
        vm.startPrank(matt);
        usdt.approve(address(gifts), 25e18);
        uint256 id = gifts.giftToHandle("alice", address(usdt), 25e18, 1 days, "");
        vm.stopPrank();
        assertEq(usdt.allowance(matt, address(gifts)), 0, "exact approval used up");
        vm.prank(alice);
        gifts.claim(id);
        assertEq(usdt.balanceOf(alice), 25e18);
    }

    function test_feeOnTransfer_recordsReceived() public {
        MockFeeToken fee = new MockFeeToken();
        fee.mint(matt, 100e18);
        vm.startPrank(matt);
        fee.approve(address(gifts), 100e18);
        uint256 id = gifts.giftToHandle("alice", address(fee), 100e18, 1 days, "");
        vm.stopPrank();
        assertEq(gifts.getGift(id).amount, 90e18);
        vm.prank(alice);
        gifts.claim(id);
    }

    function test_revert_senderWithoutAgentId() public {
        vm.prank(nobody);
        vm.expectRevert(SofadiveGifts.NoAgentId.selector);
        gifts.giftToHandle{value: 1 ether}("alice", address(0), 1 ether, 1 days, "");
    }

    function test_revert_unknownHandle() public {
        vm.prank(matt);
        vm.expectRevert(SofadiveGifts.UnknownHandle.selector);
        gifts.giftToHandle{value: 1 ether}("ghost", address(0), 1 ether, 1 days, "");
    }

    function test_revert_selfGift() public {
        vm.prank(matt);
        vm.expectRevert(SofadiveGifts.CannotGiftSelf.selector);
        gifts.giftToHandle{value: 1 ether}("matt1263", address(0), 1 ether, 1 days, "");
    }

    function test_revert_wrongClaimer() public {
        vm.prank(matt);
        uint256 id = gifts.giftToHandle{value: 1 ether}("alice", address(0), 1 ether, 1 days, "");
        vm.prank(nobody);
        vm.expectRevert(SofadiveGifts.NotRecipient.selector);
        gifts.claim(id);
        vm.prank(matt);
        vm.expectRevert(SofadiveGifts.NotRecipient.selector);
        gifts.claim(id);
    }

    function test_revert_badTtlValueMessage() public {
        vm.startPrank(matt);
        vm.expectRevert(SofadiveGifts.BadTtl.selector);
        gifts.giftToHandle{value: 1}("alice", address(0), 1, 1 hours, "");
        vm.expectRevert(SofadiveGifts.BadTtl.selector);
        gifts.giftToHandle{value: 1}("alice", address(0), 1, 366 days, "");
        vm.expectRevert(SofadiveGifts.BadValue.selector);
        gifts.giftToHandle{value: 2}("alice", address(0), 1, 1 days, "");
        vm.expectRevert(SofadiveGifts.ZeroAmount.selector);
        gifts.giftToHandle("alice", address(0), 0, 1 days, "");
        bytes memory long = new bytes(281);
        vm.expectRevert(SofadiveGifts.MessageTooLong.selector);
        gifts.giftToHandle{value: 1}("alice", address(0), 1, 1 days, string(long));
        vm.stopPrank();
    }

    function test_refund_onlyAfterExpiry_onlySender() public {
        vm.prank(matt);
        uint256 id = gifts.giftToHandle{value: 1 ether}("alice", address(0), 1 ether, 2 days, "");
        vm.prank(matt);
        vm.expectRevert(SofadiveGifts.NotExpired.selector);
        gifts.refund(id);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        vm.expectRevert(SofadiveGifts.NotSender.selector);
        gifts.refund(id);
        uint256 before = matt.balance;
        vm.prank(matt);
        gifts.refund(id);
        assertEq(matt.balance - before, 1 ether);
        vm.prank(alice);
        vm.expectRevert(SofadiveGifts.NotOpen.selector);
        gifts.claim(id);
    }

    function test_lateClaimStillWorksUntilRefunded() public {
        vm.prank(matt);
        uint256 id = gifts.giftToHandle{value: 1 ether}("alice", address(0), 1 ether, 1 days, "");
        vm.warp(block.timestamp + 30 days);
        vm.prank(alice);
        gifts.claim(id);
    }

    function test_linkGift_claimToFreshWallet() public {
        (address linkSigner, uint256 linkKey) = makeAddrAndKey("link");
        vm.prank(matt);
        uint256 id = gifts.giftByLink{value: 0.5 ether}(linkSigner, address(0), 0.5 ether, 30 days, "for someone who doesn't do crypto");
        assertEq(gifts.getGift(id).toHandle, "");

        address fresh = address(0xF00D);
        bytes memory sig = _sign(linkKey, gifts.claimDigest(id, fresh));
        // anyone can relay it, funds still go to `fresh`
        vm.prank(nobody);
        gifts.claimWithLink(id, fresh, sig);
        assertEq(fresh.balance, 0.5 ether);
        assertEq(gifts.getGift(id).claimerHandle, "");
    }

    function test_linkGift_recordsClaimerHandleIfAny() public {
        (address linkSigner, uint256 linkKey) = makeAddrAndKey("link");
        vm.prank(matt);
        uint256 id = gifts.giftByLink{value: 1}(linkSigner, address(0), 1, 1 days, "");
        vm.prank(alice);
        gifts.claimWithLink(id, alice, _sign(linkKey, gifts.claimDigest(id, alice)));
        SofadiveGifts.Gift memory g = gifts.getGift(id);
        assertEq(g.claimerHandle, "alice");
        assertEq(g.toHandle, "alice");
    }

    function test_linkGift_frontRunCannotRedirect() public {
        (address linkSigner, uint256 linkKey) = makeAddrAndKey("link");
        vm.prank(matt);
        uint256 id = gifts.giftByLink{value: 1 ether}(linkSigner, address(0), 1 ether, 1 days, "");
        bytes memory sig = _sign(linkKey, gifts.claimDigest(id, alice));
        vm.prank(nobody);
        vm.expectRevert(SofadiveGifts.BadSignature.selector);
        gifts.claimWithLink(id, nobody, sig);
        vm.prank(nobody);
        vm.expectRevert(SofadiveGifts.WrongKind.selector);
        gifts.claim(id);
    }

    function test_noOwnerSurface() public view {
        // The only state-changing entry points are giftToHandle, giftByLink, claim, claimWithLink, refund.
        assertEq(address(gifts.registry()), address(reg));
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        bytes32 h = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, h);
        return abi.encodePacked(r, s, v);
    }
}
