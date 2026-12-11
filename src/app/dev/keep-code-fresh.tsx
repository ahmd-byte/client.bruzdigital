"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The code changes every 30 seconds, so keep asking for the newest. */
export function KeepCodeFresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
