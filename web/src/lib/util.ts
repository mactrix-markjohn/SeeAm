export function slugify(input: string): string {
  return (
    input
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}

export function formatNaira(n: number | null | undefined): string {
  if (n == null) return "";
  return "₦" + n.toLocaleString("en-NG");
}

export function formatDims(h: number, w: number, d: number): string {
  const f = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  return `H ${f(h)} × W ${f(w)} × D ${f(d)} cm`;
}

export function deviceType(ua: string | null): string {
  if (!ua) return "unknown";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}
