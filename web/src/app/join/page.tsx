import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = {
  title: "Join the WhatsApp group",
  description: "See products turned into true-to-size 3D, and be among the first sellers to try SeeAm.",
};

/** Bio links can carry ?from=tiktok, which is saved in the sheet as where they came from. */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  return (
    <div className="relative min-h-dvh overflow-clip">
      <div className="spot -top-48 h-[560px] w-[760px]" aria-hidden="true" />
      <header className="relative mx-auto flex max-w-[480px] items-center px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2">
        <Logo size={24} />
      </header>
      <main className="relative mx-auto w-full max-w-[480px] px-5 pt-6 pb-14 sm:pt-12">
        <JoinForm source={typeof from === "string" ? from : ""} />
      </main>
    </div>
  );
}
