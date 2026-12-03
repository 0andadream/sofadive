#!/usr/bin/env python3
"""Copy the compiled SofadiveGifts bytecode + ABI into src/data for the app and /deploy page. Run after `forge build`."""
import json
a = json.load(open("out/SofadiveGifts.sol/SofadiveGifts.json"))
json.dump(
    {
        "contract": "SofadiveGifts",
        "solc": a["metadata"]["compiler"]["version"],
        "optimizer": {"enabled": True, "runs": 200, "viaIR": True, "evm": "shanghai"},
        "bytecode": a["bytecode"]["object"],
        "abi": a["abi"],
    },
    open("../src/data/sofadive-gifts.json", "w"),
)
print("wrote src/data/sofadive-gifts.json")
