"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** While a model is being made: ask the server to move the job forward, then refresh the page. */
export function AutoRefresh({ productId, everyMs = 5000 }: { productId: string; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = async () => {
      try {
        await fetch(`/api/products/${productId}/status`, { method: "POST" });
      } catch {
        /* try again next round */
      }
      if (stopped) return;
      router.refresh();
      timer = setTimeout(step, everyMs);
    };
    timer = setTimeout(step, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [router, productId, everyMs]);
  return null;
}

export function ActionButton({
  url,
  body,
  label,
  confirm,
  variant = "primary",
}: {
  url: string;
  body?: object;
  label: string;
  confirm?: string;
  variant?: "primary" | "secondary" | "danger";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        className={`btn-${variant} w-full`}
        disabled={busy}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setError(null);
          const res = await fetch(url, { method: "POST", body: JSON.stringify(body ?? {}), headers: { "Content-Type": "application/json" } });
          setBusy(false);
          if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "Something went wrong");
          else router.refresh();
        }}
      >
        {busy ? "Working…" : label}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function DeleteButton({ productId }: { productId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="text-sm font-medium text-danger underline disabled:opacity-50"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("Delete this draft? This can’t be undone.")) return;
        setBusy(true);
        const res = await fetch(`/api/products/${productId}`, { method: "DELETE" });
        setBusy(false);
        if (res.ok) router.push("/dashboard");
        else window.alert((await res.json().catch(() => ({}))).error ?? "Could not delete");
      }}
    >
      {busy ? "Deleting…" : "Delete draft"}
    </button>
  );
}

export function ShareBox({ url, productName, qrDataUrl }: { url: string; productName: string; qrDataUrl: string }) {
  const [copied, setCopied] = useState(false);
  const waText = encodeURIComponent(`See the ${productName} in your own room, at real size: ${url}`);
  return (
    <div className="card space-y-3 p-5">
      <h2 className="font-semibold">Share your 3D link</h2>
      <div className="flex gap-2">
        <input readOnly value={url} className="input font-mono text-sm" onFocus={(e) => e.target.select()} aria-label="Product link" />
        <button
          className="btn-secondary shrink-0"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener" className="btn-primary w-full">
        Share on WhatsApp
      </a>
      <div className="flex items-center gap-4 border-t border-line pt-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} alt="QR code for this product" className="h-24 w-24 rounded-lg border border-line" />
        <div className="space-y-1">
          <p className="text-sm">Print this QR code for your shop. Customers scan it to see the product in 3D.</p>
          <a href={qrDataUrl} download={`${productName}-qr.png`} className="text-sm font-medium text-brand underline">Download QR code</a>
        </div>
      </div>
    </div>
  );
}
