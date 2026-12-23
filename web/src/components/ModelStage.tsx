"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArDock, chromeLink, useInApp } from "./ArDock";

/**
 * The 3D model on the showroom floor, under a spotlight, with the brass rule
 * showing its real width. Loads lazily on slow connections. Opens the camera
 * view (AR) from the button under it, or from the shopper page's fixed bar.
 */

type Props = {
  src: string;
  poster: string | null;
  alt: string;
  /** Real size in cm. The brass rule shows the width, drawn about as wide as the model appears. */
  size?: { w: number; h: number; d: number };
  modelBytes?: number | null;
  /** When set, 3D interactions and AR launches are recorded. */
  trackProductId?: string;
  /** Load the model straight away (vendor/admin preview). */
  eager?: boolean;
  /** POST a rendered front view to this URL once the model has loaded. */
  capturePosterUrl?: string;
  /** Show the "See it in your space" button under the tile. */
  showAR?: boolean;
  /** Shopper page: the fixed bar with the camera button, and where its chat link goes. */
  chatHref?: string;
  /** Start AR as soon as the model loads (the room link). */
  autoAR?: boolean;
  className?: string;
  /** Extra content laid over the tile (chips). */
  children?: React.ReactNode;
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

/** Fetch the model without a tap only on fast connections without Data Saver. */
function shouldAutoLoad(bytes?: number | null, shopper = false) {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData) return false;
  // Shoppers came to see the product, so only Data Saver and very slow networks wait for a tap.
  if (shopper) return !c?.effectiveType?.includes("2g");
  if (c?.effectiveType && c.effectiveType !== "4g") return false;
  return !bytes || bytes <= 3.5 * 1024 * 1024;
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** The model is framed by its overall size, so its width takes roughly this share of the stage. */
function ruleWidth({ w, h, d }: { w: number; h: number; d: number }) {
  const share = (w / Math.hypot(w, h, d)) * 1.1;
  return Math.round(Math.min(0.82, Math.max(0.42, share)) * 100);
}

function TurnIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
    </svg>
  );
}

export function RoomIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 15.5 12 19l8-3.5M4 15.5 12 12l8 3.5M4 15.5V9l8-3.5L20 9v6.5" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  );
}

export function ModelStage({
  src,
  poster,
  alt,
  size,
  modelBytes,
  trackProductId,
  eager,
  capturePosterUrl,
  showAR = true,
  autoAR = false,
  chatHref,
  className = "",
  children,
}: Props) {
  const ref = useRef<MVElement | null>(null);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [canAR, setCanAR] = useState<boolean | null>(null);
  const [arFailed, setArFailed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [tapAgain, setTapAgain] = useState(false);
  const [seen, setSeen] = useState(false);
  const [progress, setProgress] = useState(0);
  const inApp = useInApp();
  const shopper = !!chatHref;
  const wantAR = useRef(false);
  /** An attempt the shopper didn't tap for; the browser may refuse it, which isn't an error. */
  const unprompted = useRef(false);
  const autoTried = useRef(false);
  const interacted = useRef(false);

  // The room link: load the model at once and open AR when it is ready.
  useEffect(() => {
    if (!autoAR || autoTried.current) return;
    autoTried.current = true;
    wantAR.current = true;
    setWaiting(true);
    setRequested(true);
  }, [autoAR]);

  useEffect(() => {
    if (!requested && !eager && !shouldAutoLoad(modelBytes, shopper)) return;
    let cancelled = false;
    import("@google/model-viewer").then(() => {
      if (cancelled) return;
      setRequested(true);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [requested, eager, modelBytes, shopper]);

  useEffect(() => {
    const el = ref.current;
    if (!ready || !el) return;
    const onLoad = () => {
      setLoaded(true);
      setCanAR(!!el.canActivateAR);
      // The viewer can still be asking the phone what it supports.
      if (!el.canActivateAR) setTimeout(() => setCanAR(!!el.canActivateAR), 800);
      if (capturePosterUrl) {
        // Capture once the model has been drawn. The server refuses a blank picture,
        // so a capture that came too early is simply tried again a little later.
        const capture = async (attempt: number) => {
          try {
            const blob = await el.toBlob?.({ mimeType: "image/png" });
            const res = blob ? await fetch(capturePosterUrl, { method: "POST", body: blob }) : null;
            if ((!res || res.status === 422) && attempt < 4) setTimeout(() => capture(attempt + 1), 1500);
          } catch {
            /* the provider's preview stays as the poster */
          }
        };
        setTimeout(() => capture(1), 1500);
      }
      if (!wantAR.current) return;
      wantAR.current = false;
      setWaiting(false);
      if (!el.canActivateAR) return;
      // Android only opens the camera view from a fresh tap, and a refused try would switch the
      // viewer to a weaker mode, so ask for the tap. iPhones may allow it straight away.
      const nav = navigator as Navigator & { userActivation?: { isActive: boolean } };
      if (nav.userActivation?.isActive === false && /Android/i.test(nav.userAgent)) {
        setTapAgain(true);
        return;
      }
      unprompted.current = true;
      el.activateAR?.().catch(() => setTapAgain(true));
      setTapAgain(true);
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
      if (status === "session-started") {
        if (trackProductId) track(trackProductId, "ar_launch");
        setArFailed(false);
        setTapAgain(false);
        setSeen(true);
      }
      if (status === "failed" && !unprompted.current) setArFailed(true);
    };
    const onProgress = (e: Event) => setProgress((e as CustomEvent<{ totalProgress: number }>).detail?.totalProgress ?? 0);
    el.addEventListener("progress", onProgress);
    el.addEventListener("load", onLoad);
    el.addEventListener("camera-change", onCamera);
    el.addEventListener("ar-status", onAR);
    return () => {
      el.removeEventListener("progress", onProgress);
      el.removeEventListener("load", onLoad);
      el.removeEventListener("camera-change", onCamera);
      el.removeEventListener("ar-status", onAR);
    };
  }, [ready, trackProductId, capturePosterUrl]);

  /** The tap itself opens the camera: the phone shows its own "move your phone" help from there. */
  const openAR = useCallback(() => {
    const el = ref.current;
    if (trackProductId) track(trackProductId, "ar_tap");
    unprompted.current = false;
    setArFailed(false);
    if (loaded && el?.canActivateAR) {
      // iPhone and Scene Viewer leave the page without telling it, so coming back counts as seen.
      const back = () => {
        if (document.visibilityState !== "visible") return;
        document.removeEventListener("visibilitychange", back);
        setTapAgain(false);
        setSeen(true);
      };
      document.addEventListener("visibilitychange", back);
      el.activateAR?.().catch(() => setArFailed(true));
      return;
    }
    if (loaded) return;
    wantAR.current = true;
    setWaiting(true);
    setRequested(true);
  }, [loaded, trackProductId]);

  const mb = modelBytes ? (modelBytes / 1024 / 1024).toFixed(1) : null;

  return (
    <div className={className}>
      <div className="stage-floor relative aspect-square w-full">
        {size && (
          <div className="rule absolute top-[7%] left-1/2 z-[1] -translate-x-1/2" style={{ width: `${ruleWidth(size)}%` }} aria-hidden="true">
            <span>{fmt(size.w)} cm wide</span>
          </div>
        )}
        {poster && !loaded && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={alt} className="absolute inset-0 h-full w-full object-contain px-6 pt-12 pb-4" fetchPriority="high" />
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
            camera-orbit="30deg 68deg 115%"
            min-camera-orbit="auto 25deg auto"
            max-camera-orbit="auto 88deg auto"
            touch-action="pan-y"
            shadow-intensity="1"
            shadow-softness="0.7"
            exposure="1.5"
            tone-mapping="neutral"
            interaction-prompt="none"
            loading="eager"
            className="stage-floor"
            style={{ position: "absolute", inset: 0, opacity: loaded ? 1 : 0, transition: "opacity 300ms var(--ease-out)" }}
          >
            <span slot="ar-button" />
          </model-viewer>
        )}
        {children}
        {!requested && (
          <button onClick={() => setRequested(true)} className="tag absolute right-2 bottom-2 z-[2] min-h-10 border border-line-strong bg-floor/80 px-3.5 text-[14px] text-ink backdrop-blur-sm">
            <TurnIcon />
            Turn in 3D{mb ? <span className="font-medium text-ink-3">{mb} MB</span> : null}
          </button>
        )}
        {requested && !loaded && (
          <span className="tag absolute right-2 bottom-2 z-[2] bg-floor/80 text-ink-2" role="status">
            Loading 3D
          </span>
        )}
        {loaded && (
          <span className="tag pointer-events-none absolute right-2 bottom-2 z-[2] bg-floor/70 text-ink-2">
            <TurnIcon />
            Drag to turn
          </span>
        )}
      </div>

      {chatHref && (
        <ArDock
          state={{ waiting, tapAgain, requested, loaded, progress, canAR, failed: arFailed, seen }}
          mb={mb}
          chatHref={chatHref}
          onOpen={openAR}
          onChat={() => trackProductId && track(trackProductId, "whatsapp_tap")}
        />
      )}

      {showAR && !(loaded && canAR === false) && (
        <button onClick={openAR} className="btn-brass mt-3 w-full" aria-busy={waiting}>
          <RoomIcon />
          {tapAgain ? "Open my camera" : waiting ? "Getting it ready" : "See it in your space"}
        </button>
      )}
      {showAR && loaded && canAR === false && (
        <p className="panel mt-3 px-4 py-3 text-[14.5px] text-ink-2">
          Open this page on your phone to see the product in your space. Here you can turn it around and zoom.
        </p>
      )}
      {showAR && arFailed && (
        <p className="mt-3 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
          The camera view didn’t open. Try again
          {inApp === "android" ? (
            <>
              , or{" "}
              <button className="font-semibold underline" onClick={() => (location.href = chromeLink())}>
                open this page in Chrome
              </button>
            </>
          ) : null}
          .
        </p>
      )}
    </div>
  );
}
