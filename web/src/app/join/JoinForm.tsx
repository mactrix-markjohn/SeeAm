"use client";

import { useActionState, useEffect, useRef } from "react";
import { join, type JoinState } from "./actions";
import { SELLS } from "./options";

export function JoinForm({ source }: { source: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(join, {});
  const form = useRef<HTMLFormElement>(null);
  const { errors, values, groupUrl } = state;

  useEffect(() => {
    if (groupUrl) window.location.assign(groupUrl);
    else if (errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] input')?.focus();
  }, [groupUrl, errors]);

  if (groupUrl) {
    return (
      <div role="status">
        <h1 className="cond text-[48px]">You’re in. Opening WhatsApp.</h1>
        <p className="mt-4 text-[17px] text-ink-2">If WhatsApp doesn’t open by itself, tap the button.</p>
        <a href={groupUrl} className="btn-brass mt-7 w-full">
          Open the WhatsApp group
        </a>
      </div>
    );
  }

  return (
    <>
      <h1 className="cond text-[48px]">Join the WhatsApp group</h1>
      <p className="mt-3 text-[17px] text-ink-2">
        See how sellers’ photos become 3D products that buyers can place in their own room. Three quick questions, then you’re in.
      </p>

      <form ref={form} action={action} noValidate className="mt-8 grid gap-7">
        <input type="hidden" name="source" value={source} />
        <div className="hidden" aria-hidden="true">
          <input name="website" tabIndex={-1} autoComplete="off" />
        </div>

        <div>
          <label htmlFor="name" className="field-label">
            Your name or shop name
          </label>
          <input
            id="name"
            name="name"
            className="field"
            autoComplete="name"
            maxLength={80}
            defaultValue={values?.name}
            aria-invalid={!!errors?.name}
            aria-describedby={errors?.name ? "name-error" : undefined}
          />
          <FieldError id="name-error" text={errors?.name} />
        </div>

        <div>
          <label htmlFor="phone" className="field-label">
            WhatsApp number
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            className="field"
            autoComplete="tel"
            defaultValue={values?.phone}
            aria-invalid={!!errors?.phone}
            aria-describedby={errors?.phone ? "phone-error" : "phone-hint"}
          />
          {errors?.phone ? (
            <FieldError id="phone-error" text={errors.phone} />
          ) : (
            <p id="phone-hint" className="field-hint">
              Like 0803 123 4567. Outside Nigeria, start with + and your country code.
            </p>
          )}
        </div>

        <fieldset data-invalid={errors?.sells ? "" : undefined} aria-describedby={errors?.sells ? "sells-error" : undefined}>
          <legend className="field-label">What do you sell? Pick all that fit.</legend>
          <div className="flex flex-wrap gap-2.5">
            {SELLS.map((s) => (
              <label
                key={s}
                className="flex min-h-12 cursor-pointer items-center rounded-r border border-line-strong bg-raised px-4 text-[16px] font-medium transition-colors select-none hover:border-ink-3 has-checked:border-brass has-checked:bg-brass-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brass"
              >
                <input type="checkbox" name="sells" value={s} defaultChecked={values?.sells.includes(s)} className="sr-only" />
                {s}
              </label>
            ))}
          </div>
          <FieldError id="sells-error" text={errors?.sells} />
        </fieldset>

        <div>
          <button className="btn-brass w-full" disabled={pending}>
            {pending ? "Saving…" : "Continue to WhatsApp"}
          </button>
          <FieldError id="form-error" text={errors?.form} />
          <p className="mt-3 text-[14px] text-ink-3">We’ll only use your details to contact you about SeeAm.</p>
        </div>
      </form>
    </>
  );
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} role="alert" className="mt-2 text-[14.5px] font-medium text-bad">
      {text}
    </p>
  ) : null;
}
