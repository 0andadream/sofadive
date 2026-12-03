import type { Metadata } from "next";
import { GiftClaim } from "@/components/GiftClaim";

export const metadata: Metadata = { title: "You've got a gift · Sofadive" };

export default async function GiftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <main className="wrap dash" style={{ maxWidth: 680 }}><GiftClaim id={id} /></main>;
}
