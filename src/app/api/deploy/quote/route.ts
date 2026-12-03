import { isAddress, formatEther, getAddress } from "viem";
import { bscClient } from "@/lib/chain";
import { CREATE2_DEPLOYER, deployCalldata, predictedGiftsAddress } from "@/lib/gifts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const FALLBACK_GAS = 2_300_000n;

/** Gas quote for the one-time GiftBox deploy, plus whether it's already deployed at the predicted address. */
export async function GET(req: Request) {
  const from = new URL(req.url).searchParams.get("from") ?? "";
  const c = bscClient();
  const [code, gasPrice] = await Promise.all([c.getCode({ address: predictedGiftsAddress }).catch(() => undefined), c.getGasPrice()]);
  const deployed = !!code && code !== "0x";
  let estimated = 0n;
  let estimateError: string | null = null;
  if (!deployed) {
    try {
      estimated = await c.estimateGas({ account: isAddress(from) ? getAddress(from) : undefined, to: CREATE2_DEPLOYER, data: deployCalldata, value: 0n });
    } catch (e) {
      estimateError = (e as Error).message.split("\n")[0];
    }
  }
  const gas = estimated > 0n ? (estimated * 125n) / 100n : FALLBACK_GAS;
  const balance = isAddress(from) ? await c.getBalance({ address: getAddress(from) }).catch(() => null) : null;
  const cost = gas * gasPrice;
  return Response.json({
    predicted: predictedGiftsAddress,
    deployed,
    gas: gas.toString(),
    estimated: estimated.toString(),
    estimateError,
    gasPrice: gasPrice.toString(),
    costBnb: formatEther(cost),
    balanceBnb: balance === null ? null : formatEther(balance),
    enough: balance === null ? null : balance >= cost,
  });
}
