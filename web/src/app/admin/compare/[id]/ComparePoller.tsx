"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function ComparePoller({ productId }: { productId: string }) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = async () => {
      await fetch(`/api/admin/compare/${productId}/status`, { method: "POST" }).catch(() => undefined);
      if (stopped) return;
      router.refresh();
      timer = setTimeout(step, 6000);
    };
    timer = setTimeout(step, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [router, productId]);
  return null;
}
