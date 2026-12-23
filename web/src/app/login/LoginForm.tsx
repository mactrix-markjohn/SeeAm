"use client";

import { Logo } from "@/components/Logo";
import { demoLogin } from "./actions";
import { GoogleButton } from "./GoogleButton";

/** Sign-in screen: Google only. New sellers get their free tries here. */
export function LoginForm({
  firebase,
  emulator,
  freeTries,
  demo,
}: {
  firebase: { apiKey: string; authDomain: string };
  emulator: string;
  freeTries: number;
  /** Local work only: a way into the demo shop without Google. */
  demo: boolean;
}) {
  return (
    <div className="min-h-full lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="relative overflow-clip">
        <div
          className="spot -top-48 h-[560px] w-[760px] lg:hidden"
          aria-hidden="true"
        />
        <header className="relative mx-auto flex max-w-6xl items-center px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-2 sm:px-6">
          <Logo size={24} />
        </header>
        <main className="relative mx-auto w-full max-w-[420px] px-5 pt-10 pb-14 sm:pt-16 lg:pt-[14vh]">
          <h1 className="cond text-[52px]">Try it on your own product</h1>
          <p className="mt-3 text-[16px] text-ink-2">
            Turn photos of what you sell into a 3D product your customers can see in their own space. You get{" "}
            {freeTries} free {freeTries === 1 ? "try" : "tries"}, no card needed.
          </p>
          <div className="mt-8">
            <GoogleButton firebase={firebase} emulator={emulator} />
          </div>
          <p className="mt-4 text-[14px] text-ink-3">
            Already have a shop here? Use the same Google account to get back in.
          </p>
          {demo && (
            <form action={demoLogin} className="mt-8 border-t border-line pt-6">
              <button className="btn-out w-full">Demo shop (local only)</button>
            </form>
          )}
        </main>
      </div>

      {/* Desktop: the showroom beside the form, so signing in still feels like the product. */}
      <aside
        className="stage-floor relative hidden overflow-clip border-l border-line lg:flex lg:flex-col lg:justify-between lg:p-14"
        aria-hidden="true"
      >
        <div className="spot top-[18%] h-[640px] w-[900px]" />
        <p className="cond relative max-w-[12ch] text-[64px] xl:text-[76px]">
          Every product at its real size.
        </p>
        <div className="relative mx-auto w-[min(440px,80%)]">
          <div className="rule mx-auto w-[80%]">
            <span>100.9 cm wide</span>
          </div>
          <span className="absolute inset-x-[12%] bottom-[2%] h-[12%] rounded-[50%] bg-black/70 blur-xl" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/home/chair.webp"
            alt=""
            className="relative mt-4 w-full brightness-[.92]"
          />
        </div>
        <ul className="relative grid gap-3 text-[15.5px] text-ink-2">
          {[
            "Make a 3D listing from 2 to 4 phone photos",
            "Buyers place it in their space from one link",
            "They message you on WhatsApp, already sure it fits",
          ].map((t) => (
            <li key={t} className="flex gap-2.5">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="mt-[3px] shrink-0 text-brass"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              {t}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
