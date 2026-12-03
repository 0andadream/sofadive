// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function allowance(address, address) external view returns (uint256);
}

interface ISmartRouter {
    function multicall(uint256 deadline, bytes[] calldata data) external payable returns (bytes[] memory);
    function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to)
        external
        payable
        returns (uint256);
    function unwrapWETH9(uint256 amountMinimum, address recipient) external payable;
}

interface IV2Router {
    function getAmountsOut(uint256, address[] calldata) external view returns (uint256[] memory);
}

/// Proves the exact transaction shape Sofadive's Dust Collector builds in the browser:
/// one exact-amount approval per token, then ONE PancakeSwap Smart Router multicall that swaps all of them.
contract DustBundleForkTest is Test {
    ISmartRouter constant ROUTER = ISmartRouter(0x13f4EA83D0bd40E75C8222255bc855a974568Dd4);
    IV2Router constant V2 = IV2Router(0x10ED43C718714eb63d5aA57B78B54704E256024E);
    address constant USDT = 0x55d398326f99059fF775485246999027B3197955;
    address constant WBNB = 0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c;
    address constant CAKE = 0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82;
    address constant XVS = 0xcF6BB5389c92Bdda8a3747Ddb454cB7a64626C63;
    address constant ADDRESS_THIS = address(2);
    address user = makeAddr("dusty-user");
    bool live;

    function setUp() public {
        string memory rpc = vm.envOr("BSC_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        uint256 blockNo = vm.envOr("BSC_FORK_BLOCK", uint256(0));
        if (blockNo == 0) vm.createSelectFork(rpc);
        else vm.createSelectFork(rpc, blockNo);
        live = true;
        deal(CAKE, user, 3e18);
        deal(XVS, user, 1e18);
    }

    function _path(address a, address b, address c) internal pure returns (address[] memory p) {
        if (c == address(0)) {
            p = new address[](2);
            p[0] = a;
            p[1] = b;
        } else {
            p = new address[](3);
            p[0] = a;
            p[1] = b;
            p[2] = c;
        }
    }

    function test_fork_dustToUsdt_oneMulticall() public {
        if (!live) return;
        address[] memory p1 = _path(CAKE, USDT, address(0));
        address[] memory p2 = _path(XVS, WBNB, USDT);
        uint256 q1 = V2.getAmountsOut(3e18, p1)[1];
        uint256 q2 = V2.getAmountsOut(1e18, p2)[2];
        uint256 min1 = q1 * 9900 / 10000; // 1% slippage
        uint256 min2 = q2 * 9900 / 10000;

        vm.startPrank(user);
        IERC20(CAKE).approve(address(ROUTER), 3e18);
        IERC20(XVS).approve(address(ROUTER), 1e18);
        bytes[] memory calls = new bytes[](2);
        calls[0] = abi.encodeCall(ISmartRouter.swapExactTokensForTokens, (3e18, min1, p1, user));
        calls[1] = abi.encodeCall(ISmartRouter.swapExactTokensForTokens, (1e18, min2, p2, user));
        ROUTER.multicall(block.timestamp + 600, calls);
        vm.stopPrank();

        assertEq(IERC20(CAKE).balanceOf(user), 0);
        assertEq(IERC20(XVS).balanceOf(user), 0);
        assertGe(IERC20(USDT).balanceOf(user), min1 + min2);
        assertEq(IERC20(CAKE).allowance(user, address(ROUTER)), 0, "exact approval fully used");
        emit log_named_decimal_uint("USDT out", IERC20(USDT).balanceOf(user), 18);
    }

    function test_fork_dustToBnb_unwrapsAtEnd() public {
        if (!live) return;
        address[] memory p1 = _path(CAKE, WBNB, address(0));
        address[] memory p2 = _path(XVS, WBNB, address(0));
        uint256 q = V2.getAmountsOut(3e18, p1)[1] + V2.getAmountsOut(1e18, p2)[1];
        uint256 minTotal = q * 9900 / 10000;

        vm.startPrank(user);
        IERC20(CAKE).approve(address(ROUTER), 3e18);
        IERC20(XVS).approve(address(ROUTER), 1e18);
        bytes[] memory calls = new bytes[](3);
        calls[0] = abi.encodeCall(ISmartRouter.swapExactTokensForTokens, (3e18, 0, p1, ADDRESS_THIS));
        calls[1] = abi.encodeCall(ISmartRouter.swapExactTokensForTokens, (1e18, 0, p2, ADDRESS_THIS));
        calls[2] = abi.encodeCall(ISmartRouter.unwrapWETH9, (minTotal, user));
        uint256 before = user.balance;
        ROUTER.multicall(block.timestamp + 600, calls);
        vm.stopPrank();

        assertGe(user.balance - before, minTotal);
        emit log_named_decimal_uint("BNB out", user.balance - before, 18);
    }

    function test_fork_slippageGuardReverts() public {
        if (!live) return;
        address[] memory p1 = _path(CAKE, USDT, address(0));
        uint256 q1 = V2.getAmountsOut(3e18, p1)[1];
        vm.startPrank(user);
        IERC20(CAKE).approve(address(ROUTER), 3e18);
        bytes[] memory calls = new bytes[](1);
        calls[0] = abi.encodeCall(ISmartRouter.swapExactTokensForTokens, (3e18, q1 * 2, p1, user));
        vm.expectRevert();
        ROUTER.multicall(block.timestamp + 600, calls);
        vm.stopPrank();
    }
}
