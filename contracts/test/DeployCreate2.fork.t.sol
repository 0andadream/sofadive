// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {SofadiveGifts, IAgentIdRegistry} from "../src/SofadiveGifts.sol";

/// The exact deploy the /deploy page sends: salt ++ initCode to the public CREATE2 deployer, from Matt's wallet.
contract DeployCreate2ForkTest is Test {
    address constant DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant REGISTRY = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;
    address constant MATT = 0x7ce583167c54Cf70e52dcfc6037594b2db5d5516;

    function test_Create2DeployFromMatt() public {
        string memory rpc = vm.envOr("BSC_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);
        bytes32 salt = keccak256("sofadive.gifts.v1");
        bytes memory init = abi.encodePacked(type(SofadiveGifts).creationCode, abi.encode(REGISTRY));
        address predicted = address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), DEPLOYER, salt, keccak256(init))))));
        vm.prank(MATT);
        (bool ok, bytes memory ret) = DEPLOYER.call(abi.encodePacked(salt, init));
        assertTrue(ok);
        assertEq(address(bytes20(ret)), predicted);
        assertEq(address(SofadiveGifts(payable(predicted)).registry()), REGISTRY);
        assertEq(SofadiveGifts(payable(predicted)).giftCount(), 0);
        emit log_named_address("predicted", predicted);
    }
}
