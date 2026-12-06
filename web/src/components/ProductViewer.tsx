"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  poster: string | null;
  alt: string;
  modelBytes?: number | null;
  /** When set, page views, 3D interactions and AR launches are recorded. */
  trackProductId?: string;
  /** Load the model straight away (vendor/admin preview). */
  eager?: boolean;
  /** POST a rendered front view to this URL once the model has loaded. */
  capturePosterUrl?: string;
};

type MVElement = HTMLElement & {
  canActivateAR?: boolean;
  activateAR?: () => Promise<void>;
  toBlob?: (opts?: { mimeType?: string; idealAspect?: boolean }) => Promise<Blob>;
};

export function track(productId: string, type: string) {
  const body = JSON.stringify({ productId, type });
  if (navigator.sendBeacon) navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
  else fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
}

/** Decide whether to fetch the model without a tap: only on fast connections without Data Saver. */
function shouldAutoLoad(bytes?: number | null) {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData) return false;
  if (c?.effectiveType && c.effectiveType !== "4g") return false;
  return !bytes || bytes <= 3.5 * 1024 * 1024;
}

function isInAppBrowser() {
  return /Instagram|FBAN|FBAV|FB_IAB|Line\/|Twitter/i.test(navigator.userAgent);
}

export function ProductViewer({ src, poster, alt, modelBytes, trackProductId, eager, capturePosterUrl }: Props) {
  const ref = useRef<MVElement | null>(null);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [canAR, setCanAR] = useState<boolean | null>(null);
  const [arFailed, setArFailed] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const wantAR = useRef(false);
  const interacted = useRef(false);

  useEffect(() => {
    if (!requested && !eager && !shouldAutoLoad(modelBytes)) return;
    let cancelled = false;
    import("@google/model-viewer").then(() => {
      if (cancelled) return;
      setRequested(true);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [requested, eager, modelBytes]);

  useEffect(() => {
    const el = ref.current;
    if (!ready || !el) return;
    const onLoad = () => {
      setLoaded(true);
      setCanAR(!!el.canActivateAR);
      if (capturePosterUrl) {
        // Wait a few frames so the first render is complete.
        setTimeout(async () => {
          try {
            const blob = await el.toBlob?.({ mimeType: "image/png" });
            if (blob) await fetch(capturePosterUrl, { method: "POST", body: blob });
          } catch {
            /* the Tripo preview stays as the poster */
          }
        }, 800);
      }
      if (wantAR.current && el.canActivateAR) {
        wantAR.current = false;
        el.activateAR?.().catch(() => undefined);
      }
    };
    const onCamera = (e: Event) => {
      const source = (e as CustomEvent<{ source: string }>).detail?.source;
      if (source === "user-interaction" && !interacted.current) {
        interacted.current = true;
        if (trackProductId) track(trackProductId, "interact");
      }
    };
    const onAR = (e: Event) => {
      const status = (e as CustomEvent<{ status: string }>).detail?.status;
      if (status === "session-started" && trackProductId) track(trackProductId, "ar_launch");
      if (status === "failed") setArFailed(true);
    };
    el.addEventListener("load", onLoad);
    el.addEventListener("camera-change", onCamera);
    el.addEventListener("ar-status", onAR);
    return () => {
      el.removeEventListener("load", onLoad);
      el.removeEventListener("camera-change", onCamera);
      el.removeEventListener("ar-status", onAR);
    };
  }, [ready, trackProductId, capturePosterUrl]);

  function startAR() {
    const el = ref.current;
    // Quick Look and Scene Viewer report launches only partly, so count the tap too.
    if (trackProductId && !el?.canActivateAR) track(trackProductId, "ar_tap");
    if (loaded && el?.canActivateAR) {
      if (trackProductId) track(trackProductId, "ar_launch");
      el.activateAR?.().catch(() => setArFailed(true));
      return;
    }
    wantAR.current = true;
    setRequested(true);
  }

  function onPrimary() {
    if (!localStorage.getItem("seeam_ar_howto")) {
      setShowHowTo(true);
      return;
    }
    startAR();
  }

  const mb = modelBytes ? (modelBytes / 1024 / 1024).toFixed(1) : null;
  const chromeIntent =
    typeof window !== "undefined"
      ? `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`
      : "#";

  return (
    <div className="space-y-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#efece5]">
        {poster && !loaded && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={alt} className="absolute inset-0 h-full w-full object-contain" fetchPriority="high" />
        )}
        {ready && (
          <model-viewer
            ref={ref as React.Ref<HTMLElement>}
            src={src}
            alt={alt}
            ar
            ar-modes="webxr scene-viewer quick-look"
            ar-scale="fixed"
            ar-placement="floor"
            camera-controls
            touch-action="pan-y"
            shadow-intensity="1"
            interaction-prompt="auto"
            loading="eager"
            style={{ position: "absolute", inset: 0, opacity: loaded ? 1 : 0, transition: "opacity .3s" }}
          >
            <span slot="ar-button" />
          </model-viewer>
        )}
        {!requested && (
          <button onClick={() => setRequested(true)} className="absolute inset-x-4 bottom-4 btn-secondary shadow-sm">
            Spin in 3D{mb ? ` (${mb} MB)` : ""}
          </button>
        )}
        {requested && !loaded && (
          <div className="absolute inset-x-0 bottom-4 text-center text-sm text-muted">Loading 3D model…</div>
        )}
      </div>

      <button onClick={onPrimary} className="btn-primary w-full text-base">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        View in your space
      </button>

      {loaded && canAR === false && (
        <p className="rounded-xl bg-background p-3 text-sm text-muted">
          This phone or browser can’t show AR, but you can spin and zoom the product above.
          {isInAppBrowser() && (
            <> Opened from Instagram? <a className="font-medium text-brand underline" href={chromeIntent}>Open in Chrome</a> to try AR.</>
          )}
        </p>
      )}
      {arFailed && (
        <p className="rounded-xl bg-warn-soft p-3 text-sm">
          AR didn’t start. <a className="font-medium underline" href={chromeIntent}>Open in Chrome</a> and try again.
        </p>
      )}

      {showHowTo && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="howto-title">
          <div className="card w-full max-w-sm space-y-3 p-5">
            <h2 id="howto-title" className="text-lg font-semibold">See it in your room</h2>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Point your phone at the floor.</li>
              <li>Move it slowly from side to side until the product appears.</li>
              <li>Drag to move it. It stays at its real size.</li>
            </ol>
            <button
              className="btn-primary w-full"
              onClick={() => {
                localStorage.setItem("seeam_ar_howto", "1");
                setShowHowTo(false);
                startAR();
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
