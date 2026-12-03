import { concatHex, encodeAbiParameters, getContractAddress, keccak256, toHex, type Abi, type Hex } from "viem";
import artifact from "@/data/sofadive-gifts.json";
import { AGENT_ID_REGISTRY, CREATE2_DEPLOYER } from "./addresses";

export const giftsAbi = artifact.abi as Abi;
export const giftsArtifact = { contract: artifact.contract, solc: artifact.solc, optimizer: artifact.optimizer };

/** Arachnid's deterministic CREATE2 deployer, live on BNB Chain since 2021. Calldata = salt ++ initCode. */
export { CREATE2_DEPLOYER };
export const DEPLOY_SALT = keccak256(toHex("sofadive.gifts.v1"));
export const initCode = concatHex([artifact.bytecode as Hex, encodeAbiParameters([{ type: "address" }], [AGENT_ID_REGISTRY])]);
export const constructorArgs = encodeAbiParameters([{ type: "address" }], [AGENT_ID_REGISTRY]);
/** What a deploy transaction sends to the CREATE2 deployer. */
export const deployCalldata = concatHex([DEPLOY_SALT, initCode]);
export const predictedGiftsAddress = getContractAddress({ opcode: "CREATE2", from: CREATE2_DEPLOYER, salt: DEPLOY_SALT, bytecode: initCode });

export const GiftKind = ["handle", "link"] as const;
export const GiftStatus = ["none", "open", "claimed", "refunded"] as const;

export type GiftView = {
  id: string;
  sender: string;
  token: string;
  tokenSymbol: string;
  decimals: number;
  amount: string;
  amountHuman: number;
  linkSigner: string;
  claimer: string;
  createdAt: number;
  expiresAt: number;
  kind: (typeof GiftKind)[number];
  status: (typeof GiftStatus)[number];
  fromHandle: string;
  toHandle: string;
  claimerHandle: string;
  message: string;
};

export const TTL_OPTIONS = [
  { label: "7 days", sec: 7 * 86400 },
  { label: "30 days", sec: 30 * 86400 },
  { label: "90 days", sec: 90 * 86400 },
];
