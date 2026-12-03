"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Address, Hex } from "viem";

/**
 * Who's diving. Lives in this browser tab only (sessionStorage). The server never stores a session; every API call
 * carries the sign-in signature, and every transaction is signed by the user's own wallet.
 */
export type Mode = "browser" | "agent" | "preview";
export type Session = { mode: Mode; address: Address; proof?: { issuedAt: number; signature: Hex } };
type Ctx = { session: Session | null; setSession: (s: Session | null) => void; ready: boolean };
const C = createContext<Ctx>({ session: null, setSession: () => {}, ready: false });
const KEY = "sofadive.session.v1";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, set] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as Session;
        if (!s.proof || Date.now() - s.proof.issuedAt < 23 * 3600_000) set(s);
      }
    } catch {}
    setReady(true);
  }, []);
  const setSession = useCallback((s: Session | null) => {
    set(s);
    try {
      if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
      else sessionStorage.removeItem(KEY);
    } catch {}
  }, []);
  return <C.Provider value={{ session, setSession, ready }}>{children}</C.Provider>;
}
export const useSession = () => useContext(C);

export function authBody(s: Session | null) {
  return s ? { address: s.address, proof: s.proof } : {};
}

/** `/scan?sample=1`: a fixed agent-mode session that is never stored and never signs anything. */
export function SampleSession({ address, children }: { address: Address; children: ReactNode }) {
  return <C.Provider value={{ session: { mode: "agent", address }, setSession: () => {}, ready: true }}>{children}</C.Provider>;
}
