import { mirrorCard } from "@/lib/mirrorCard";
import { unpackMirror } from "@/lib/mirrorShare";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ d: string }> }) {
  const m = unpackMirror((await ctx.params).d);
  return mirrorCard(m ?? {});
}
