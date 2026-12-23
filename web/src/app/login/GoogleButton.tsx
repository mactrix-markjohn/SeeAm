"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { Auth, GoogleAuthProvider } from "firebase/auth";
import { googleLogin } from "./actions";

type Ready = { auth: Auth; provider: GoogleAuthProvider; popup: typeof import("firebase/auth").signInWithPopup };

/** Google refuses to sign people in inside these apps' own browsers. */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\//i;
const noop = () => () => {};
const inAppBrowser = () => (IN_APP.test(navigator.userAgent) ? (/Android/i.test(navigator.userAgent) ? "android" : "ios") : "");

export function GoogleButton({ firebase, emulator }: { firebase: { apiKey: string; authDomain: string }; emulator: string }) {
  const { apiKey, authDomain } = firebase;
  const ready = useRef<Ready | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [finishing, startFinish] = useTransition();
  const inApp = useSyncExternalStore(noop, inAppBrowser, () => "");

  // Loaded ahead of the tap: phones only allow the Google window when it opens straight from one.
  useEffect(() => {
    let cancelled = false;
    Promise.all([import("firebase/app"), import("firebase/auth")])
      .then(([app, a]) => {
        if (cancelled) return;
        const fb = app.getApps()[0] ?? app.initializeApp({ apiKey, authDomain });
        let auth: Auth;
        try {
          // Memory only: our own session cookie keeps the seller signed in.
          auth = a.initializeAuth(fb, { persistence: a.inMemoryPersistence, popupRedirectResolver: a.browserPopupRedirectResolver });
          if (emulator) a.connectAuthEmulator(auth, `http://${emulator}`, { disableWarnings: true });
        } catch {
          auth = a.getAuth(fb);
        }
        const provider = new a.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        ready.current = { auth, provider, popup: a.signInWithPopup };
        setLoaded(true);
      })
      .catch(() => !cancelled && setError("Google sign-in didn’t load. Check your connection and refresh the page."));
    return () => {
      cancelled = true;
    };
  }, [apiKey, authDomain, emulator]);

  async function signIn() {
    const r = ready.current;
    if (!r) return;
    setError(null);
    setOpening(true);
    try {
      const { user } = await r.popup(r.auth, r.provider);
      const token = await user.getIdToken();
      startFinish(async () => {
        const res = await googleLogin(token);
        if (res?.error) setError(res.error);
      });
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      console.error("[login]", code || e);
      setError(
        code === "auth/popup-blocked"
          ? "Your browser blocked the Google window. Allow pop-ups for this site, then try again."
          : code === "auth/network-request-failed"
            ? "The connection dropped. Try again."
            : "Google sign-in didn’t finish. Try again.",
      );
    } finally {
      setOpening(false);
    }
  }

  if (inApp) {
    return (
      <div className="panel p-5 text-[15px] text-ink-2">
        <p className="font-semibold text-ink">Open this page in {inApp === "android" ? "Chrome" : "Safari"}</p>
        <p className="mt-1">
          Google doesn’t allow sign-in inside this app.
          {inApp === "ios" && " Tap the menu (•••) at the top of the screen, then choose “Open in browser”."}
        </p>
        {inApp === "android" && (
          <button
            className="btn-brass mt-4 w-full"
            onClick={() => {
              location.href = `intent://${location.host}/login#Intent;scheme=https;package=com.android.chrome;end`;
            }}
          >
            Open in Chrome
          </button>
        )}
      </div>
    );
  }

  const busy = opening || finishing;
  return (
    <>
      <button type="button" onClick={signIn} disabled={!loaded || busy} aria-busy={busy} className="btn-brass w-full">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-white" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 48 48">
            <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10.1 10.1 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.1Z" />
            <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.9-12.3-9H4.3v5.7A22 22 0 0 0 24 46Z" />
            <path fill="#FBBC05" d="M11.7 28.2a13.2 13.2 0 0 1 0-8.4v-5.7H4.3a22 22 0 0 0 0 19.8l7.4-5.7Z" />
            <path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3A22 22 0 0 0 4.3 14.1l7.4 5.7c1.8-5.2 6.6-9 12.3-9Z" />
          </svg>
        </span>
        {finishing ? "Opening your shop" : opening ? "Waiting for Google" : "Continue with Google"}
      </button>
      {error && (
        <p className="mt-3 rounded-[var(--r)] bg-bad-soft px-4 py-3 text-[14.5px] text-bad" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
