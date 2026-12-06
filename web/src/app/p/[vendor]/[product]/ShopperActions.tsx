"use client";

import { useEffect } from "react";
import { track } from "@/components/ProductViewer";

export function TrackView({ productId }: { productId: string }) {
  useEffect(() => {
    const key = `seeam_viewed_${productId}`;
    // One view per browser session, so refreshes don't inflate counts.
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    track(productId, "view");
  }, [productId]);
  return null;
}

export function WhatsAppButton({ productId, href }: { productId: string; href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      onClick={() => track(productId, "whatsapp_tap")}
      className="btn w-full bg-[#25d366] text-base text-[#0b2e17] hover:bg-[#1ebe5a]"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" />
      </svg>
      Chat seller on WhatsApp
    </a>
  );
}
