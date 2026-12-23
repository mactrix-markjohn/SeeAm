import { GoogleAuth } from "google-auth-library";
import { config } from "./config";
import { fdb, nowIso } from "./db";

/**
 * People who fill in /join before entering the WhatsApp group. Each one is saved in
 * Firestore first, then copied to the owner's Google Sheet, so a sheet problem never
 * loses anyone: rows that fail are sent again after the next signup.
 */

export type Signup = {
  name: string;
  phone: string;
  /** The exact items they sell, as typed. The first signups picked from a list. */
  sells: string | string[];
  source: string | null;
  created_at: string;
  /** 1 once the row is in the sheet. */
  in_sheet: 0 | 1;
  /** Set while a request is writing the row, so two requests don't both add it. */
  sending_until: number;
};

const signups = () => fdb().collection("signups");
const HEADERS = ["Date (Lagos)", "Name or shop", "WhatsApp number", "What they sell", "Came from"];
const SEND_MS = 60_000;

/** Saves a signup. The number is the key, so signing up twice adds one row. */
export async function saveSignup(s: Pick<Signup, "name" | "phone" | "sells" | "source">): Promise<void> {
  const row: Signup = { ...s, created_at: nowIso(), in_sheet: 0, sending_until: 0 };
  try {
    await signups().doc(s.phone).create(row);
  } catch (e) {
    if ((e as { code?: number }).code !== 6) throw e; // 6 = already signed up
  }
}

let auth: GoogleAuth | undefined;

async function sheets<T>(path: string, body?: unknown): Promise<T> {
  auth ??= new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const client = await auth.getClient();
  const res = await client.request<T>({
    url: `https://sheets.googleapis.com/v4/spreadsheets/${config.signupSheetId}/values/${path}`,
    method: body ? "POST" : "GET",
    data: body,
  });
  return res.data;
}

/** RAW keeps "+234…" as text and stops anything typed in the form running as a formula. */
const append = (rows: string[][]) => sheets(`A1:E1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values: rows });

function toRow(s: Signup): string[] {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
  return [date.format(new Date(s.created_at)), s.name, s.phone, [s.sells].flat().join(", "), s.source ?? ""];
}

/** Copies every signup that isn't in the sheet yet. Never throws. */
export async function syncSignups(): Promise<void> {
  if (!config.signupSheetId) return;
  const claimed: { ref: FirebaseFirestore.DocumentReference; data: Signup }[] = [];
  try {
    const waiting = await signups().where("in_sheet", "==", 0).limit(100).get();
    for (const doc of waiting.docs) {
      const data = await fdb().runTransaction(async (tx) => {
        const now = (await tx.get(doc.ref)).data() as Signup | undefined;
        if (!now || now.in_sheet || now.sending_until > Date.now()) return null;
        tx.update(doc.ref, { sending_until: Date.now() + SEND_MS });
        return now;
      });
      if (data) claimed.push({ ref: doc.ref, data });
    }
    if (!claimed.length) return;
    claimed.sort((a, b) => a.data.created_at.localeCompare(b.data.created_at));

    const top = await sheets<{ values?: string[][] }>("A1:E1");
    const rows = claimed.map((c) => toRow(c.data));
    await append(top.values?.length ? rows : [HEADERS, ...rows]);

    const done = fdb().batch();
    for (const c of claimed) done.update(c.ref, { in_sheet: 1 });
    await done.commit();
  } catch (e) {
    // The message only: the full error carries the request, which holds people's numbers.
    console.error("[signups] sheet sync failed:", (e as Error).message);
  }
}
