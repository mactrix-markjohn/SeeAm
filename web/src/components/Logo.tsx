import Link from "next/link";

export function Logo({ href = "/", size = 24 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="cond text-ink no-underline" style={{ fontSize: size, letterSpacing: "0.01em" }} aria-label="SeeAm home">
      SEEAM
    </Link>
  );
}
