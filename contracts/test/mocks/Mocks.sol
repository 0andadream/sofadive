// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IAgentIdRegistry} from "../../src/SofadiveGifts.sol";

contract MockRegistry is IAgentIdRegistry {
    mapping(string => address) public owners;
    mapping(address => string) public handles;

    function set(address who, string calldata h) external {
        owners[h] = who;
        handles[who] = h;
    }

    function ownerOfHandle(string calldata h) external view returns (address) {
        return owners[h];
    }

    function handleOf(address who) external view returns (string memory) {
        return handles[who];
    }
}

/// USDT-style: transfer/transferFrom return nothing.
contract MockNoReturnToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 a) external {
        balanceOf[to] += a;
    }

    function approve(address s, uint256 a) external {
        allowance[msg.sender][s] = a;
    }

    function transfer(address to, uint256 a) external {
        balanceOf[msg.sender] -= a;
        balanceOf[to] += a;
    }

    function transferFrom(address f, address to, uint256 a) external {
        allowance[f][msg.sender] -= a;
        balanceOf[f] -= a;
        balanceOf[to] += a;
    }
}

/// Takes a 10% fee on every transfer.
contract MockFeeToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 a) external {
        balanceOf[to] += a;
    }

    function approve(address s, uint256 a) external returns (bool) {
        allowance[msg.sender][s] = a;
        return true;
    }

    function transfer(address to, uint256 a) external returns (bool) {
        balanceOf[msg.sender] -= a;
        balanceOf[to] += a - a / 10;
        return true;
    }

    function transferFrom(address f, address to, uint256 a) external returns (bool) {
        allowance[f][msg.sender] -= a;
        balanceOf[f] -= a;
        balanceOf[to] += a - a / 10;
        return true;
    }
}
