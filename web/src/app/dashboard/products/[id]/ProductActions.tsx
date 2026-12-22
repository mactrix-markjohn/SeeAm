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
    <div>
      <button
        className={`${variant === "primary" ? "btn-brass" : variant === "danger" ? "btn-danger" : "btn-out"} w-full`}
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
        {busy ? "Working" : label}
      </button>
      {error && (
        <p className="mt-2 rounded-[var(--r)] bg-bad-soft px-3 py-2 text-[14px] text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function DeleteButton({ productId }: { productId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-quiet justify-self-start px-0 text-bad hover:text-bad disabled:opacity-50"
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
      {busy ? "Deleting" : "Delete this draft"}
    </button>
  );
}

export function ShareBox({
  url,
  arUrl,
  productName,
  qrDataUrl,
  pageHref,
}: {
  url: string;
  arUrl: string;
  productName: string;
  qrDataUrl: string;
  pageHref: string;
}) {
  const [copied, setCopied] = useState(false);
  const [arCopied, setArCopied] = useState(false);
  const waText = encodeURIComponent(`See the ${productName} in your own room, at real size: ${url}`);
  return (
    <section className="mt-6">
      <h2 className="text-[19px] font-semibold">Share your 3D link</h2>
      <div className="mt-3 flex gap-2">
        <input readOnly value={url} className="field min-w-0 text-[14.5px]" onFocus={(e) => e.target.select()} aria-label="Product link" />
        <button
          className="btn-out shrink-0 px-4"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <h3 className="mt-5 text-[15px] font-semibold">Room link</h3>
      <p className="mt-1 text-[14px] text-ink-2">
        Opens straight in the buyer’s room on their phone, at real size. Good for posts and Status.
      </p>
      <div className="mt-2 flex gap-2">
        <input readOnly value={arUrl} className="field min-w-0 text-[14.5px]" onFocus={(e) => e.target.select()} aria-label="Room link" />
        <button
          className="btn-out shrink-0 px-4"
          onClick={async () => {
            await navigator.clipboard.writeText(arUrl);
            setArCopied(true);
            setTimeout(() => setArCopied(false), 2000);
          }}
        >
          <span aria-live="polite">{arCopied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noopener" className="btn-brass">
          Share on WhatsApp
        </a>
        <a href={pageHref} target="_blank" rel="noopener" className="btn-out">
          Open the product page
        </a>
      </div>
      <div className="mt-5 flex items-center gap-4 border-t border-line pt-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrDataUrl} alt="QR code for this product" className="h-24 w-24 shrink-0 rounded-[var(--r)]" />
        <div>
          <p className="text-[14.5px] text-ink-2">Print this code for your shop. Buyers scan it to see the product in 3D.</p>
          <a href={qrDataUrl} download={`${productName}-qr.png`} className="mt-1 inline-block text-[14.5px] font-semibold text-brass underline">
            Download the QR code
          </a>
        </div>
      </div>
    </section>
  );
}

/** Hide a live listing from buyers, or show a hidden one again. Asks first before hiding. */
export function VisibilityButton({ productId, hidden }: { productId: string; hidden: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/products/${productId}/visibility`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hidden: !hidden }),
    });
    setBusy(false);
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "Something went wrong");
    else {
      setConfirming(false);
      router.refresh();
    }
  }

  if (hidden) {
    return (
      <div>
        <button className="btn-brass w-full" onClick={go} disabled={busy} aria-busy={busy}>
          {busy ? "Working" : "Show it to buyers again"}
        </button>
        {error && <p className="mt-2 text-[14px] text-bad">{error}</p>}
      </div>
    );
  }
  if (!confirming) {
    return (
      <button className="btn-out w-full" onClick={() => setConfirming(true)}>
        Hide from buyers
      </button>
    );
  }
  return (
    <div className="rounded-[var(--r-panel)] border border-line-strong p-4" role="group" aria-label="Hide this listing">
      <p className="font-semibold">Hide this listing?</p>
      <p className="mt-1 text-[14.5px] text-ink-2">
        Buyers who open the link see that it isn’t available, and it leaves your shop page. You can show it again any time; the link stays the same.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button className="btn-out min-h-12" onClick={() => setConfirming(false)} disabled={busy}>
          Keep it live
        </button>
        <button className="btn-brass min-h-12" onClick={go} disabled={busy} aria-busy={busy} autoFocus>
          {busy ? "Hiding" : "Hide it"}
        </button>
      </div>
      {error && <p className="mt-2 text-[14px] text-bad">{error}</p>}
    </div>
  );
}
