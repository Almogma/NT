/**
 * The owner's orders. They are kept by a small service behind a password (see ORDERS.md), never on this site.
 * Nothing of them is saved in the browser: they stay in memory, and the session ends with the tab.
 */
import type { Order } from "../desk/model";
import { storeKey } from "./store";

const SERVICE = "https://tcg-ma-orders.pages.dev";
const ROUNDS = 600_000;

/** An order as the service keeps it. It names its product, because the product may belong to another game. */
export type KeptOrder = Order & { title: { en: string; he: string }; release: string | null };
interface Words {
  en: string;
  he: string;
}
export const STANDS = ["ordered", "open", "ask", "back", "will", "maybe", "silent"] as const;
export type Stand = (typeof STANDS)[number];
/** Where things stand with one store. The table is written by Claude, after each check of the mailbox (ORDERS.md). */
export interface Shop {
  /** The store's id on this site, where it has one. */
  id: string;
  name: string;
  country: string | null;
  /** Used where the game that is open does not know the store. */
  score: number;
  stand: Stand;
  status: Words;
  price?: Words;
  advice?: Words;
  next: Words;
  /** Whose turn it is: Claude's, the store's or the owner's. */
  turn: "us" | "store" | "you";
  /** The day of the next step. */
  due?: string;
  /** The last letter, theirs or ours. */
  heard: string;
  url?: string;
}
export type Trouble = "password" | "wait" | "link" | "session" | "failed";
export class Refused extends Error {
  constructor(readonly why: Trouble) {
    super(why);
  }
}

const KEY = storeKey("ordersSession");
let token: string | null = null;
try {
  token = sessionStorage.getItem(KEY);
} catch {
  // Without storage the session lasts until the page is loaded again.
}
function keep(next: string | null): void {
  token = next;
  try {
    if (next) sessionStorage.setItem(KEY, next);
    else sessionStorage.removeItem(KEY);
  } catch {
    // The same.
  }
}
export const signedIn = (): boolean => token !== null;

async function ask<T>(path: string, body?: object): Promise<T> {
  let response: Response;
  let answer: { error?: Trouble };
  try {
    response = await fetch(SERVICE + path, {
      method: body ? "POST" : "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15_000),
      headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    answer = await response.json();
  } catch {
    throw new Refused("failed");
  }
  if (response.ok) return answer as T;
  if (answer.error === "session") keep(null);
  throw new Refused(["password", "wait", "link", "session"].includes(answer.error!) ? answer.error! : "failed");
}

const hex = (bytes: ArrayBuffer | Uint8Array): string => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
/** Slow on purpose, so that guessing is slow too. The password itself never leaves this function. */
export async function stretch(password: string, salt: string): Promise<string> {
  const typed = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: ROUNDS }, typed, 256));
}

const state = (): Promise<{ ready: boolean; salt: string | null }> => ask("/state");
export const ready = async (): Promise<boolean> => (await state()).ready;

export async function signIn(password: string): Promise<void> {
  const { salt } = await state();
  keep((await ask<{ token: string }>("/login", { key: await stretch(password, salt ?? "") })).token);
}
export async function choosePassword(code: string, password: string): Promise<void> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(32)));
  keep((await ask<{ token: string }>("/setup", { code, salt, key: await stretch(password, salt) })).token);
}
export const read = (): Promise<{ orders: KeptOrder[]; updated: string | null; shops: Shop[]; shops_updated: string | null }> => ask("/orders");
export async function signOut(): Promise<void> {
  const leaving = ask("/logout", {}).catch(() => null);
  keep(null);
  await leaving;
}
