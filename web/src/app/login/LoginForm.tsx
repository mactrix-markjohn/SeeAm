"use client";

import { Logo } from "@/components/Logo";
import { demoLogin } from "./actions";

/**
 * Sign-in screen. The real sign-in method is still to be chosen; until then the only
 * way in is the demo shop. No phone-number login: the owner ruled it out.
 */
export function LoginForm({ demo }: { demo: boolean }) {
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
          <h1 className="cond text-[52px]">Log in</h1>
          {demo ? (
            <>
              <p className="mt-3 text-[16px] text-ink-2">
                SeeAm is in test mode. Enter as the demo shop to try everything:
                it has free test credits and can approve listings as admin.
              </p>
              <form action={demoLogin} className="mt-8">
                <button className="btn-brass w-full">
                  Continue as the demo shop
                </button>
              </form>
            </>
          ) : (
            <p className="mt-3 text-[16px] text-ink-2">
              Seller accounts open soon.
            </p>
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
            "Buyers place it in their room from one link",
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
