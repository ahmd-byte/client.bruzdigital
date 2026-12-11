"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const MINUTE = 60_000;

/** Brings the page up to date when someone comes back to it after a while. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < MINUTE) return;
      last = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [router]);
  return null;
}
