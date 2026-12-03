import type { Metadata } from "next";
import { Suspense } from "react";
import { ScanApp } from "@/components/ScanApp";

export const metadata: Metadata = { title: "Scan · Sofadive" };

export default function ScanPage() {
  return (
    <Suspense>
      <ScanApp />
    </Suspense>
  );
}
