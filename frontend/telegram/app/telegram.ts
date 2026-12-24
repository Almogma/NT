/** The few things this page asks of Telegram around it, without Telegram's own script, which the page's rules would not load. */
type Bridge = { TelegramWebviewProxy?: { postEvent(type: string, data: string): void }; external?: { notify?: (text: string) => void } };

/** Telegram opens the page with its own values after the #. */
export const inside = /tgWebApp/.test(location.hash);

export function tell(type: string, data: object = {}): void {
  if (!inside) return;
  const w = window as unknown as Bridge;
  if (w.TelegramWebviewProxy) w.TelegramWebviewProxy.postEvent(type, JSON.stringify(data));
  else if (w.external?.notify) w.external.notify(JSON.stringify({ eventType: type, eventData: data }));
  else if (window.parent !== window) window.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), "https://web.telegram.org");
}

/** What Telegram sends back, such as a press on its back button. */
export function hear(type: string, then: () => void): void {
  const receive = (name: string): void => { if (name === type) then(); };
  const w = window as unknown as { Telegram?: { WebView?: { receiveEvent?: (name: string, data: unknown) => void } }; TelegramGameProxy?: { receiveEvent(name: string, data: unknown): void }; TelegramGameProxy_receiveEvent?: (name: string, data: unknown) => void };
  w.Telegram = { WebView: { receiveEvent: receive } };
  w.TelegramGameProxy = { receiveEvent: receive };
  w.TelegramGameProxy_receiveEvent = receive;
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== "https://web.telegram.org") return;
    try {
      receive((JSON.parse(String(event.data)) as { eventType?: string }).eventType ?? "");
    } catch {
      // Not a message of Telegram's.
    }
  });
}

/** A shop opens in the phone's own browser, and this page stays where it is. */
export function mountLinks(): void {
  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[target]");
    if (!link || !inside) return;
    event.preventDefault();
    tell("web_app_open_link", { url: link.href });
  });
}
