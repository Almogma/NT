/** The few calls to Telegram. The token is part of the address, so no error may ever show one. */
import type { Message } from "./render";

export class TelegramError extends Error {
  constructor(message: string, readonly code: number, readonly retryAfter: number | null = null) {
    super(message);
  }
}
export type Call = <T = unknown>(method: string, body: object) => Promise<T>;

export const caller = (token: string, send: typeof fetch = fetch): Call => async <T>(method: string, body: object): Promise<T> => {
  let answer: Response;
  try {
    answer = await send(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch (error) {
    throw new TelegramError(`${method}: no answer (${error instanceof Error ? error.name : "error"})`, 0);
  }
  const said = (await answer.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };
  if (!answer.ok || !said.ok) throw new TelegramError(`${method}: ${answer.status} ${(said.description ?? "").replaceAll(token, "…").slice(0, 200)}`, answer.status, said.parameters?.retry_after ?? null);
  return said.result as T;
};

/** How a new message is sent: with a real photo above it, or as text. */
export const outgoing = (message: Message): [method: string, body: object] =>
  message.large && message.photo
    ? ["sendPhoto", { photo: message.photo, caption: message.text, parse_mode: "HTML", ...(message.silent && { disable_notification: true }), reply_markup: { inline_keyboard: message.buttons } }]
    : ["sendMessage", body(message)];

/** The picture stands above the text as a link's preview. A real photo allows only 1,024 letters below it. */
export const body = (message: Message): object => ({
  text: message.text.length > 4000 ? cut(message.text) : message.text,
  parse_mode: "HTML",
  ...(message.silent && { disable_notification: true }),
  link_preview_options: message.photo ? { url: message.photo, prefer_large_media: true, show_above_text: true } : { is_disabled: true },
  reply_markup: { inline_keyboard: message.buttons },
});

/** Whole paragraphs only, so that no tag stays open. */
function cut(text: string): string {
  const parts = text.split("\n\n");
  while (parts.length > 1 && parts.join("\n\n").length > 4000) parts.pop();
  const kept = parts.join("\n\n");
  return kept.length > 4000 ? kept.replace(/<[^>]*>/g, "").slice(0, 3900) : kept;
}
