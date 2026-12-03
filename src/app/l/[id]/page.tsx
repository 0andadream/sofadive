import type { Metadata } from "next";
import { LinkClaim } from "@/components/GiftClaim";

export const metadata: Metadata = { title: "Someone sent you a gift · Sofadive", robots: { index: false } };

export default async function LinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="wrap dash" style={{ maxWidth: 680 }}><LinkClaim id={id} /></main>;
}
