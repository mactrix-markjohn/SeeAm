"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The landing page's live demonstration: a real 3D model turning slowly on the
 * showroom floor, with brass measuring lines that stay attached to its edges as it
 * turns. Visitors can switch products, drag to turn, and on a phone place the
 * product in their own room.
 */

export type ShowcaseProduct = {
  id: string;
  /** What kind of product it is, shown on the switcher. */
  category: string;
  name: string;
  src: string;
  thumb: string;
  w: number;
  d: number;
  h: number;
  price: string;
};

type MV = HTMLElement & {
  canActivateAR?: boolean;
  activateAR?: () => Promise<void>;
  queryHotspot?: (
    name: string,
  ) => { canvasPosition: { x: number; y: number } } | null;
  jumpCameraToGoal?: () => void;
  getDimensions?: () => { x: number; y: number; z: number };
  getBoundingBoxCenter?: () => { x: number; y: number; z: number };
};

type Box = {
  cx: number;
  cy: number;
  cz: number;
  w: number;
  h: number;
  d: number;
};

const x = (c: string) => c.toLowerCase();
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** The eight corners of the model's bounding box, in metres: c = on the floor, t = on top. */
function points(b: Box) {
  const [x0, x1] = [b.cx - b.w / 2, b.cx + b.w / 2];
  const [z0, z1] = [b.cz - b.d / 2, b.cz + b.d / 2];
  const [y0, y1] = [b.cy - b.h / 2, b.cy + b.h / 2];
  const floor = [
    [x0, z1],
    [x1, z1],
    [x1, z0],
    [x0, z0],
  ];
  return Object.fromEntries(
    floor.flatMap(([x, z], i) => [
      [`c${i}`, [x, y0, z]],
      [`t${i}`, [x, y1, z]],
    ]),
  ) as Record<string, number[]>;
}

type Line = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  axis: "w" | "d" | "h";
} | null;

export function Showcase({
  products,
  qr,
  guide = false,
}: {
  products: ShowcaseProduct[];
  qr?: Record<string, string>;
  /** Photo-guide mode: one product, measuring lines named "Width", "Depth", "Height", no switcher or price. */
  guide?: boolean;
}) {
  const ref = useRef<MV | null>(null);
  const svgBox = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [lines, setLines] = useState<{ w: Line; d: Line; h: Line }>({
    w: null,
    d: null,
    h: null,
  });
  const [box, setBox] = useState<Box | null>(null);
  // Stage width, so tags near the edge can move inside it.
  const [stageW, setStageW] = useState(Infinity);
  const [stageH, setStageH] = useState(Infinity);
  const [qrOpen, setQrOpen] = useState(false);
  // Narrow screens frame the product from further away so wide pieces aren't cut off.
  const [narrow, setNarrow] = useState(false);
  // Until the visitor touches it, the demo moves through the categories by itself.
  const [touched, setTouched] = useState(false);
  // Auto-play is off with Data Saver, on 2G, or when the visitor prefers less motion.
  const [autoplay, setAutoplay] = useState(false);
  const stage = useRef<HTMLDivElement | null>(null);
  const p = products[index];
  const pts = box ? points(box) : null;
  // Tall, narrow products (a blender, a vase) fill the frame top to bottom: frame them further back.
  const tall = p.h > Math.max(p.w, p.d) * 1.4;

  useEffect(() => {
    import("@google/model-viewer").then(() => {
      // A shared link can open on a chosen product, e.g. /?product=handbag (the QR code uses this).
      const i = products.findIndex(
        (x) => x.id === new URLSearchParams(location.search).get("product"),
      );
      if (i > 0) setIndex(i);
      setNarrow(window.innerWidth < 640);
      const c = (
        navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }
      ).connection;
      setAutoplay(
        !c?.saveData &&
          !/2g/.test(c?.effectiveType ?? "") &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
      setReady(true);
    });
  }, [products]);

  // Dimension the sides facing the camera, like a technical drawing, as the product turns.
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el?.queryHotspot) return;
    const q = (n: string) =>
      el.queryHotspot!(`hotspot-${n}`)?.canvasPosition as
        { x: number; y: number; z: number } | undefined;
    const c = [0, 1, 2, 3].map((i) => q(`c${i}`));
    const t = [0, 1, 2, 3].map((i) => q(`t${i}`));
    if (svgBox.current) {
      setStageW(svgBox.current.clientWidth);
      setStageH(svgBox.current.clientHeight);
    }
    if (c.some((v) => !v) || t.some((v) => !v)) return;
    const C = c as { x: number; y: number; z: number }[];
    const T = t as { x: number; y: number; z: number }[];
    // Like a technical drawing: dimension the two floor edges that meet at the corner nearest
    // the viewer (both always visible), and the height at the right-most corner, which is
    // always on the outline. Corners go round the floor: edges 0-1 and 2-3 run along the width.
    let near = 0;
    for (let i = 1; i < 4; i++) if (C[i].z < C[near].z) near = i;
    let right = 0;
    for (let i = 1; i < 4; i++) if (C[i].x > C[right].x) right = i;
    const next = (near + 1) % 4;
    const prev = (near + 3) % 4;
    const axisOf = (i: number, j: number) =>
      (Math.min(i, j) === 0 && Math.max(i, j) === 1) ||
      (Math.min(i, j) === 2 && Math.max(i, j) === 3)
        ? "w"
        : "d";
    const off = 14; // pixels outside the product
    const edge = (i: number, j: number): NonNullable<Line> => ({
      x1: C[i].x,
      y1: C[i].y + off,
      x2: C[j].x,
      y2: C[j].y + off,
      axis: axisOf(i, j),
    });
    const e1 = edge(near, next);
    const e2 = edge(near, prev);
    setLines({
      w: e1.axis === "w" ? e1 : e2,
      d: e1.axis === "w" ? e2 : e1,
      h: {
        x1: C[right].x + off * 1.6,
        y1: C[right].y,
        x2: T[right].x + off * 1.6,
        y2: T[right].y,
        axis: "h",
      },
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let raf = 0;
    const tick = () => {
      measure();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loaded, measure, index]);

  useEffect(() => {
    const el = ref.current;
    if (!ready || !el) return;
    const onLoad = () => {
      const dim = el.getDimensions?.();
      const c = el.getBoundingBoxCenter?.();
      if (dim && c)
        setBox({ cx: c.x, cy: c.y, cz: c.z, w: dim.x, h: dim.y, d: dim.z });
      setLoaded(true);
    };
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [ready, index]);

  function pick(i: number) {
    setTouched(true);
    show(i);
    // A picked product goes in the address, so the page can be shared open on it.
    const url = new URL(location.href);
    url.searchParams.set("product", products[i].id);
    history.replaceState(null, "", url);
  }

  function show(i: number) {
    if (i === index) return;
    setLoaded(false);
    setLines({ w: null, d: null, h: null });
    setBox(null);
    setIndex(i);
  }

  useEffect(() => {
    if (touched || !loaded || !autoplay) return;
    const t = setTimeout(() => {
      // Only advance while the demo is on screen and the tab is visible.
      const r = stage.current?.getBoundingClientRect();
      if (document.hidden || !r || r.bottom < 0 || r.top > window.innerHeight)
        return;
      show((index + 1) % products.length);
    }, 6500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, index, touched, autoplay]);

  function room() {
    const el = ref.current;
    if (el?.canActivateAR) el.activateAR?.().catch(() => setQrOpen(true));
    else setQrOpen(true);
  }

  return (
    <div className="relative">
      <div
        className="relative"
        ref={stage}
        onPointerDown={() => setTouched(true)}
      >
        {/* The width, set huge behind the product: the measurement is the signature. */}
        <p
          aria-hidden="true"
          className="figure pointer-events-none absolute inset-x-0 top-[2%] text-center text-[38vw] leading-none text-transparent select-none sm:text-[220px] lg:text-[300px]"
          style={{ WebkitTextStroke: "1px var(--line-strong)" }}
          key={p.id}
        >
          <span className="showcase-numeral inline-block">{fmt(p.w)}</span>
        </p>

        <div
          ref={svgBox}
          className="relative aspect-[5/4] w-full sm:aspect-[4/3]"
        >
          {ready && (
            <model-viewer
              ref={ref as React.Ref<HTMLElement>}
              key={p.id}
              src={p.src}
              alt={`3D model of a ${p.name.toLowerCase()}, ${fmt(p.w)} by ${fmt(p.d)} by ${fmt(p.h)} cm`}
              ar
              ar-modes="webxr scene-viewer quick-look"
              ar-scale="fixed"
              ar-placement="floor"
              camera-controls
              disable-zoom
              disable-pan
              auto-rotate
              auto-rotate-delay="0"
              rotation-per-second="14deg"
              // Framed with room around the product, so the floor lines and their tags stay in view.
              camera-orbit={`-32deg 68deg ${(narrow ? (guide ? 150 : 140) : guide ? 128 : 120) + (tall ? 12 : 0)}%`}
              min-camera-orbit="auto 45deg auto"
              max-camera-orbit="auto 85deg 300%"
              interaction-prompt="none"
              touch-action="pan-y"
              shadow-intensity="1"
              shadow-softness="0.6"
              exposure="1.45"
              tone-mapping="neutral"
              loading="eager"
              style={{
                position: "absolute",
                inset: 0,
                background: "transparent",
                opacity: loaded ? 1 : 0,
                transition: "opacity 500ms var(--ease-out)",
              }}
            >
              {Object.entries(pts ?? {}).map(([k, v]) => (
                <span
                  key={k}
                  slot={`hotspot-${k}`}
                  data-position={v.map((n) => `${n}m`).join(" ")}
                  className="pointer-events-none block h-px w-px opacity-0"
                />
              ))}
              <span slot="ar-button" />
            </model-viewer>
          )}

          {!loaded && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.thumb}
              alt=""
              className="absolute inset-0 m-auto max-h-[70%] max-w-[78%] object-contain opacity-60 blur-[1px]"
            />
          )}

          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
            aria-hidden="true"
          >
            {(() => {
              const items = ([lines.w, lines.h, lines.d] as const).flatMap(
                (l) =>
                  l
                    ? [
                        {
                          line: l,
                          label: `${guide ? { w: "Width ", d: "Depth ", h: "Height " }[l.axis] : ""}${fmt(l.axis === "w" ? p.w : l.axis === "d" ? p.d : p.h)} cm`,
                        },
                      ]
                    : [],
              );
              // Tags are drawn in priority order (front edge, height, side); a tag that would
              // overlap one already placed is left off, and its line still shows.
              const placed: Tag[] = [];
              return items.map(({ line, label }, i) => {
                let tag = tagFor(line, label, stageW, stageH);
                if (
                  tag &&
                  placed.some(
                    (o) =>
                      Math.abs(o.x - tag!.x) < (o.w + tag!.w) / 2 + 4 &&
                      Math.abs(o.y - tag!.y) < 26,
                  )
                )
                  tag = null;
                if (tag) placed.push(tag);
                return <Measure key={i} line={line} tag={tag} label={label} />;
              });
            })()}
          </svg>
        </div>
      </div>

      {!guide && (
        <>
          {/* Readout: which product, its real size, and the room view. */}
          <div className="relative mt-2 grid gap-4 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <p className="text-[14px] text-ink-3">
                Example listing: {x(p.category)}
              </p>
              <p className="mt-0.5 text-[19px] font-semibold">
                {p.name}{" "}
                <span className="ml-1.5 font-medium text-brass">{p.price}</span>
              </p>
              <p className="mt-1 text-[14.5px] text-ink-2">
                {fmt(p.w)} wide, {fmt(p.d)} deep, {fmt(p.h)} cm high. Drag to
                turn it.
              </p>
            </div>
            <button onClick={room} className="btn-out min-h-12 px-5">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 15.5 12 19l8-3.5M4 15.5 12 12l8 3.5M4 15.5V9l8-3.5L20 9v6.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
              See it in your space
            </button>
          </div>

          <div
            className="-mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-8 lg:overflow-visible"
            role="tablist"
            aria-label="Example products by category"
          >
            {products.map((x, i) => (
              <button
                key={x.id}
                role="tab"
                aria-selected={i === index}
                aria-label={`${x.category}: ${x.name}`}
                onClick={() => pick(i)}
                className={`group relative flex w-[92px] shrink-0 flex-col items-center overflow-clip rounded-[var(--r-panel)] border px-1.5 pt-2 pb-2 text-center transition-colors lg:w-auto ${
                  i === index
                    ? "border-brass/70 bg-raised"
                    : "border-line hover:border-line-strong"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={x.thumb}
                  alt=""
                  className={`h-10 w-full object-contain transition-opacity ${i === index ? "opacity-100" : "opacity-55 group-hover:opacity-90"}`}
                />
                <span
                  className={`mt-1.5 block w-full truncate text-[12.5px] leading-tight font-semibold lg:text-[11.5px] ${i === index ? "text-ink" : "text-ink-2"}`}
                >
                  {x.category}
                </span>
                {i === index && autoplay && !touched && loaded && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[2px] origin-left animate-[progress_6.5s_linear_both] bg-brass-fill"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-title"
          onClick={(e) => e.target === e.currentTarget && setQrOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setQrOpen(false)}
        >
          <div className="panel relative w-full max-w-sm overflow-clip p-6">
            <div className="spot -top-24 h-64 w-[140%]" aria-hidden="true" />
            <h2 id="qr-title" className="cond relative text-[34px]">
              Open it on your phone
            </h2>
            <p className="relative mt-2 text-[15px] text-ink-2">
              Scan with your phone’s camera, then tap “See it in your space” to
              place the {p.name.toLowerCase()} on your floor at its real size.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr?.[p.id]}
              alt={`QR code that opens the ${p.name.toLowerCase()} on a phone`}
              className="relative mx-auto mt-5 w-48 rounded-[var(--r)]"
            />
            <button
              className="btn-out relative mt-5 w-full"
              onClick={() => setQrOpen(false)}
              autoFocus
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type Tag = { x: number; y: number; w: number };

/** Where a line's length tag goes, or null when the line is too short to carry it. */
function tagFor(line: NonNullable<Line>, label: string, maxX = Infinity, maxY = Infinity): Tag | null {
  const t = place(line, label, maxX);
  // Never let a tag fall off the bottom of the stage.
  return t ? { ...t, y: Math.min(t.y, maxY - 14) } : null;
}

function place(line: NonNullable<Line>, label: string, maxX: number): Tag | null {
  const { x1, y1, x2, y2 } = line;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const w = label.length * 7.4 + 16;
  if (len < 28) return null;
  // Upright lines carry their tag beside them, near the top, clear of the floor corner.
  const upright = Math.abs(x2 - x1) < Math.abs(y2 - y1) * 0.35;
  // A floor line too short to carry its tag gets it just below.
  if (!upright) return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 + (len < w + 18 ? 22 : 0), w };
  // Beside the line on the right, or on its left when that would run off the stage.
  const right = (x1 + x2) / 2 + w / 2 + 8;
  return { x: right + w / 2 + 4 > maxX ? (x1 + x2) / 2 - w / 2 - 8 : right, y: y2 + (y1 - y2) * 0.25, w };
}

/** One brass dimension line with end ticks, and its length on a dark tag. */
function Measure({
  line,
  tag,
  label,
}: {
  line: NonNullable<Line>;
  tag: Tag | null;
  label: string;
}) {
  const { x1, y1, x2, y2 } = line;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 16) return null;
  const [nx, ny] = [-(y2 - y1) / len, (x2 - x1) / len];
  const t = 6;
  return (
    <g className="showcase-measure">
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="var(--brass)"
        strokeWidth="1.25"
      />
      <line
        x1={x1 - nx * t}
        y1={y1 - ny * t}
        x2={x1 + nx * t}
        y2={y1 + ny * t}
        stroke="var(--brass)"
        strokeWidth="1.25"
      />
      <line
        x1={x2 - nx * t}
        y1={y2 - ny * t}
        x2={x2 + nx * t}
        y2={y2 + ny * t}
        stroke="var(--brass)"
        strokeWidth="1.25"
      />
      {tag && (
        <>
          <rect
            x={tag.x - tag.w / 2}
            y={tag.y - 11}
            width={tag.w}
            height={22}
            rx={3}
            fill="var(--floor)"
            stroke="var(--brass)"
            strokeOpacity=".45"
          />
          <text
            x={tag.x}
            y={tag.y + 4.5}
            textAnchor="middle"
            fill="var(--brass)"
            fontSize="13"
            fontWeight="600"
            style={{ fontFamily: "var(--font-archivo)" }}
          >
            {label}
          </text>
        </>
      )}
    </g>
  );
}
