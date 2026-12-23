import { load, save } from "./store";

/**
 * Notifications from the browser itself, without a server of our own.
 *
 * Each device makes its own key pair and subscription, and shows them as one line of text.
 * The owner saves that line in the WEB_PUSH secret, and the scheduled job sends to it. Whoever
 * holds the line can send notifications to this device and nothing more.
 */
export type PushState =
  | "unsupported"
  /** iPhone and iPad allow this only after "Add to Home Screen". */
  | "needs_install"
  /** The person refused, and only the browser's own settings can change that. */
  | "blocked"
  | "off"
  | "on";

const KEY = "webPushLine";

export async function state(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return apple && !matchMedia("(display-mode: standalone)").matches ? "needs_install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return (await deviceLine()) ? "on" : "off";
}

/** This device's line for the WEB_PUSH secret, while its subscription is still in force. */
export async function deviceLine(): Promise<string | null> {
  const line = load<string | null>(KEY, null);
  const subscription = await (await registration())?.pushManager.getSubscription();
  return line && subscription && line.includes(subscription.endpoint) ? line : null;
}

/** Call from a click: browsers show the permission question only then. Null when refused. */
export async function subscribe(): Promise<string | null> {
  if ((await Notification.requestPermission()) !== "granted") return null;
  const worker = await navigator.serviceWorker.ready;
  await (await worker.pushManager.getSubscription())?.unsubscribe();
  const keys = await makeKeys();
  const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keys.public });
  const line = JSON.stringify({ subscription, key: keys.private });
  save(KEY, line);
  return line;
}

/** Stops this device at once. Its line in the secret can then be removed. */
export async function unsubscribe(): Promise<void> {
  await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
  save(KEY, null);
}

/**
 * Shows a notification from this page. It proves that the device displays them, not that the
 * scheduled job can reach it: for that, run the workflow with its test option.
 */
export async function showHere(title: string, body: string): Promise<void> {
  await (await navigator.serviceWorker.ready).showNotification(title, { body, icon: "./icon-192.png", dir: "auto" });
}

const registration = () => navigator.serviceWorker.getRegistration();

/** A P-256 pair in the form that push services (public) and the sender (private) expect. */
export async function makeKeys(): Promise<{ public: Uint8Array<ArrayBuffer>; private: string }> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { public: new Uint8Array(raw), private: d! };
}
