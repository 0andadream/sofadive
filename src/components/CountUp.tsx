"use client";
import { useEffect, useState } from "react";

/** Counts from 0 to `to` with an ease-out when mounted. */
export function CountUp({ to, ms = 1100, format = (n: number) => String(Math.round(n)) }: { to: number; ms?: number; format?: (n: number) => string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{format(v)}</>;
}
