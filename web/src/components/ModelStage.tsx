"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The 3D model on the showroom floor, under a spotlight, with the brass rule
 * showing its real width. Loads lazily on slow connections, opens the
 * room view (AR) from its own button or from any button that dispatches
 * "seeam:open-room" on window.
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
  /** Show the "See it in your room" button under the tile. */
  showAR?: boolean;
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
function shouldAutoLoad(bytes?: number | null) {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (c?.saveData) return false;
  if (c?.effectiveType && c.effectiveType !== "4g") return false;
  return !bytes || bytes <= 3.5 * 1024 * 1024;
}

const isInAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\//i.test(navigator.userAgent);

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
  className = "",
  children,
}: Props) {
  const ref = useRef<MVElement | null>(null);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [canAR, setCanAR] = useState<boolean | null>(null);
  const [arFailed, setArFailed] = useState(false);
  const [howTo, setHowTo] = useState(false);
  const wantAR = useRef(false);
  const autoTried = useRef(false);
  const interacted = useRef(false);

  // The room link: load the model at once and open AR when it is ready.
  useEffect(() => {
    if (!autoAR || autoTried.current) return;
    autoTried.current = true;
    wantAR.current = true;
    setRequested(true);
  }, [autoAR]);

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
      if (wantAR.current && el.canActivateAR) {
        wantAR.current = false;
        // A browser may refuse AR without a tap; the room button is still there.
        el.activateAR?.().catch(() => !autoAR && setArFailed(true));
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
  }, [ready, trackProductId, capturePosterUrl, autoAR]);

  function startAR() {
    const el = ref.current;
    if (trackProductId && !el?.canActivateAR) track(trackProductId, "ar_tap");
    if (loaded && el?.canActivateAR) {
      el.activateAR?.().catch(() => setArFailed(true));
      return;
    }
    wantAR.current = true;
    setRequested(true);
  }

  function onSeeInRoom() {
    if (!localStorage.getItem("seeam_ar_howto")) {
      setHowTo(true);
      return;
    }
    startAR();
  }

  const onSeeInRoomRef = useRef(onSeeInRoom);
  useEffect(() => {
    onSeeInRoomRef.current = onSeeInRoom;
  });
  useEffect(() => {
    const open = () => onSeeInRoomRef.current();
    window.addEventListener("seeam:open-room", open);
    return () => window.removeEventListener("seeam:open-room", open);
  }, []);

  const mb = modelBytes ? (modelBytes / 1024 / 1024).toFixed(1) : null;
  const chromeIntent =
    typeof window !== "undefined"
      ? `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`
      : "#";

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

      {showAR && (
        <button onClick={onSeeInRoom} className="btn-brass mt-3 w-full">
          <RoomIcon />
          See it in your room
        </button>
      )}

      {showAR && loaded && canAR === false && (
        <p className="panel mt-3 px-4 py-3 text-[14.5px] text-ink-2">
          Open this link on your phone to place it in your room. Here you can turn it around and zoom.
          {isInAppBrowser() && (
            <>
              {" "}
              Opened from Instagram?{" "}
              <a className="font-semibold text-brass underline" href={chromeIntent}>
                Open in Chrome
              </a>
            </>
          )}
        </p>
      )}
      {arFailed && (
        <p className="mt-3 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad">
          Your room view didn’t start.{" "}
          <a className="font-semibold underline" href={chromeIntent}>
            Open in Chrome
          </a>{" "}
          and try again.
        </p>
      )}

      {howTo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="howto-title"
          onClick={(e) => e.target === e.currentTarget && setHowTo(false)}
        >
          <div className="panel relative w-full max-w-sm overflow-hidden p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="spot -top-24 h-64 w-[140%]" aria-hidden="true" />
            <h2 id="howto-title" className="cond relative text-[36px]">
              Place it in your room
            </h2>
            <p className="relative mt-2 text-[15px] text-ink-2">It stays at its real size, so you can see exactly how much space it takes.</p>
            <ol className="relative mt-5 border-t border-line">
              {[
                ["Point your phone at the floor", "where it would stand"],
                ["Move the phone slowly", "until the product appears"],
                ["Drag it into place", "it won’t change size"],
              ].map(([a, b], i) => (
                <li key={a} className="flex items-baseline gap-4 border-b border-line py-3">
                  <span className="figure w-5 shrink-0 text-[26px] text-brass">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{a}</span>
                    <span className="block text-[14px] text-ink-3">{b}</span>
                  </span>
                </li>
              ))}
            </ol>
            <button
              className="btn-brass relative mt-5 w-full"
              autoFocus
              onClick={() => {
                localStorage.setItem("seeam_ar_howto", "1");
                setHowTo(false);
                startAR();
              }}
            >
              Open my camera
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
