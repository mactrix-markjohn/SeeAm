"use client";

import { useActionState } from "react";
import { confirmCode, demoLogin, requestCode, type LoginState } from "./actions";

export function LoginForm({ demo }: { demo: boolean }) {
  const [phoneState, sendAction, sending] = useActionState<LoginState, FormData>(requestCode, {
    step: "phone",
  });
  const [codeState, verifyAction, verifying] = useActionState<LoginState, FormData>(confirmCode, {
    step: "code",
  });
  const onCodeStep = phoneState.step === "code";
  const phone = phoneState.phone;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-10">
      <h1 className="text-2xl font-bold">Log in to SeeAm</h1>
      {demo && (
        <form action={demoLogin} className="card mt-6 space-y-3 border-brand/40 bg-brand-soft p-4">
          <p className="text-sm">
            <span className="font-semibold">Test mode.</span> Skip the SMS code and log in as a demo shop with free test credits.
            The demo account can also approve listings as admin.
          </p>
          <button className="btn-primary w-full">Continue as demo vendor</button>
        </form>
      )}
      <p className="hint mt-1">We’ll send a 6-digit code to your phone. New here? This creates your account.</p>

      {!onCodeStep ? (
        <form action={sendAction} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="phone">Phone number</label>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" className="input" required />
          </div>
          {phoneState.error && <p className="text-sm text-danger">{phoneState.error}</p>}
          <button className="btn-primary w-full" disabled={sending}>
            {sending ? "Sending…" : "Send code"}
          </button>
        </form>
      ) : (
        <form action={verifyAction} className="mt-6 space-y-4">
          <input type="hidden" name="phone" value={phone} />
          <div>
            <label className="label" htmlFor="code">Code sent to {phone}</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="input text-center text-2xl tracking-[0.4em]" required autoFocus />
          </div>
          {codeState.error && <p className="text-sm text-danger">{codeState.error}</p>}
          <button className="btn-primary w-full" disabled={verifying}>
            {verifying ? "Checking…" : "Log in"}
          </button>
        </form>
      )}
    </main>
  );
}
