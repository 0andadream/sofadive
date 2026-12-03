import { encodeAbiParameters, keccak256, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

/** Mirrors SofadiveGifts.claimDigest(id, to). The link key signs it EIP-191 style ("\x19Ethereum Signed Message:\n32"). */
export function claimDigest(contract: Address, id: bigint, to: Address): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, { type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "address" }],
      [keccak256(toHex("Sofadive.claimWithLink")), 56n, contract, id, to],
    ),
  );
}

export async function signLinkClaim(key: Hex, contract: Address, id: bigint, to: Address): Promise<Hex> {
  return privateKeyToAccount(key).signMessage({ message: { raw: claimDigest(contract, id, to) } });
}
