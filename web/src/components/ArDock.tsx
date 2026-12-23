"use client";

import { useSyncExternalStore } from "react";
import { RoomIcon } from "./ModelStage";

const noop = () => () => {};
const readInApp = () => {
  const ua = navigator.userAgent;
  if (!/Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\//i.test(ua)) return "";
  return /Android/i.test(ua) ? "android" : "ios";
};
/** "android" or "ios" when the page is open inside another app's browser, which often blocks the camera view. */
export const useInApp = () => useSyncExternalStore(noop, readInApp, () => "");

export const chromeLink = () => `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;

export type ArState = {
  /** The shopper tapped and the model is still coming. */
  waiting: boolean;
  /** The model arrived after the tap; the phone needs one more tap to open the camera. */
  tapAgain: boolean;
  requested: boolean;
  loaded: boolean;
  progress: number;
  /** null until the model has loaded. */
  canAR: boolean | null;
  failed: boolean;
  /** They have been in the camera view and come back. */
  seen: boolean;
};

/**
 * The one thing to do on a shopper's phone: a big button, always on screen, that opens
 * the camera. Computers show a QR code instead (see the product page).
 */
export function ArDock({ state, mb, chatHref, onOpen, onChat }: { state: ArState; mb: string | null; chatHref: string; onOpen: () => void; onChat: () => void }) {
  const inApp = useInApp();
  const { waiting, tapAgain, requested, loaded, progress, canAR, failed, seen } = state;
  const pct = Math.round(progress * 100);
  const cannot = canAR === false;
  const wrongBrowser = inApp === "android" || (inApp === "ios" && cannot);

  let note = "Opens your camera and shows it at its real size.";
  if (inApp === "android") note = "This app can’t open the camera view. Chrome can.";
  else if (inApp === "ios" && cannot) note = "Tap the menu (•••) at the top, then “Open in browser”. This app can’t open the camera view.";
  else if (cannot) note = "This phone can’t show it through the camera. Turn it around with your finger above.";
  else if (failed) note = "The camera view didn’t open. Tap to try again.";
  else if (tapAgain) note = "It’s ready. Point your phone at the floor and move it slowly.";
  else if (waiting) note = "Almost there. Keep this page open.";
  else if (!requested && mb) note = `Downloads ${mb} MB, then opens your camera.`;
  else if (seen) note = "Like it? Ask the seller about price and delivery.";

  const label = tapAgain ? "Open my camera" : waiting ? `Getting it ready${loaded ? "" : `, ${pct}%`}` : seen ? "See it again" : "See it in your space";

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-floor/95 px-4 pt-3 pb-[max(0.8rem,env(safe-area-inset-bottom))] backdrop-blur-md pointer-fine:hidden">
      <div className="mx-auto max-w-[520px]">
        <div className="flex gap-2.5">
          {wrongBrowser
            ? inApp === "android" && (
                <button className="btn-brass min-h-[60px] flex-1 text-[18px]" onClick={() => (location.href = chromeLink())}>
                  <RoomIcon size={24} />
                  Open in Chrome to see it
                </button>
              )
            : !cannot && (
                <button className={`btn-brass relative min-h-[60px] flex-1 overflow-clip text-[18px] ${waiting ? "" : "ar-call"}`} onClick={onOpen} aria-busy={waiting}>
                  {waiting && !loaded && (
                    <span className="absolute inset-y-0 left-0 bg-black/15 transition-[width] duration-300" style={{ width: `${Math.max(4, pct)}%` }} aria-hidden="true" />
                  )}
                  <span className="relative flex items-center gap-2.5">
                    <RoomIcon size={24} />
                    {label}
                  </span>
                </button>
              )}
          {(seen || cannot) && (
            <a href={chatHref} target="_blank" rel="noopener" onClick={onChat} className="btn-out min-h-[60px] flex-1 text-[17px]">
              Chat with the seller
            </a>
          )}
        </div>
        <p className="mt-2 text-center text-[13.5px] leading-snug text-ink-2" role="status">
          {note}
        </p>
      </div>
    </div>
  );
}
