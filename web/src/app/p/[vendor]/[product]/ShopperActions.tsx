"use client";

import { useEffect, useState } from "react";
import { RoomIcon, track } from "@/components/ModelStage";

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
    <a href={href} target="_blank" rel="noopener" onClick={() => track(productId, "whatsapp_tap")} className="btn-out w-full">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#25d366"
          d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"
        />
      </svg>
      Chat with the seller
    </a>
  );
}

/** Shares the page link with the phone's share sheet, or copies it. */
export function ShareButton({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* closed */
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button onClick={share} className="btn-quiet -mr-3 shrink-0">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
      </svg>
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

/** Opens the room view of the model on this page. */
export function RoomButton() {
  return (
    <button className="btn-brass w-full" onClick={() => window.dispatchEvent(new Event("seeam:open-room"))}>
      <RoomIcon />
      See it in your room
    </button>
  );
}
