/** Private stock filters narrow the additional radar alerts only. The bot's normal subscriptions
 * and the public monitoring schedule remain unchanged. Store one key per rule so two quick
 * additions cannot overwrite one another. */
import { RADAR } from "./radar";
import type { Message } from "./render";
import type { Store } from "./store";
import type { Event } from "./types";
import { escape } from "./words";

const PREFIX = "radar_track:";
const LIMIT = 24;
const UNITS = {
  case: "booster_case",
  box: "booster_box",
  blister: "blister",
  "blister-case": "blister_case",
} as const;
type Unit = keyof typeof UNITS;
type Rule = { code?: string; unit?: Unit; shop?: string };
type Meta = ReadonlyMap<string, string>;

function unitOf(raw: string): Unit | undefined {
  if (raw === "קייס" || raw === "booster_case") return "case";
  if (raw === "בוקס" || raw === "booster_box") return "box";
  if (raw === "בליסטר") return "blister";
  if (raw === "blister_case") return "blister-case";
  return Object.hasOwn(UNITS, raw) ? raw as Unit : undefined;
}

function codeOf(raw: string): string | undefined {
  const match = /^([a-z]{1,5})-?(\d{1,3})$/i.exec(raw);
  return match ? `${match[1]!.toUpperCase()}-${match[2]!.padStart(2, "0")}` : undefined;
}

const shopId = (raw: string) => raw.toLowerCase().trim().replace(/\s+/g, "-");

function parse(raw: string): Rule | null {
  const words = raw.toLowerCase().trim().split(/\s+/);
  let shop: string | undefined;
  if (words[0] === "shop") {
    shop = shopId(words.slice(1).join(" "));
    words.length = 0;
  } else if (words.at(-1)?.startsWith("@")) {
    shop = words.pop()!.slice(1);
  }
  if (shop !== undefined && !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(shop)) return null;
  const code = codeOf(words[0] ?? "");
  if (code) words.shift();
  const unit = unitOf(words[0] ?? "");
  if (unit) words.shift();
  if (words.length || !(code || shop)) return null;
  return { code, unit, shop };
}

const label = ({ code, unit, shop }: Rule): string => [code, unit, shop && `@${shop}`].filter(Boolean).join(" ");
const rules = (meta: Meta): string[] => Array.from(meta.keys()).filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length)).sort();

export function matchesTracking(event: Event, meta: Meta): boolean {
  const tracked = rules(meta);
  if (!tracked.length) return true;
  const { card } = event;
  if (!card) return false;
  const code = codeOf(card.product.code ?? "") ?? codeOf(card.product.id.replace(/-(?:en|ja|fr)$/i, ""));
  const shop = card.supplier;
  return tracked.some((name) => {
    const rule = parse(name);
    if (!rule) return false;
    if (rule.code && code !== rule.code) return false;
    if (rule.unit && card.product.unit !== UNITS[rule.unit]) return false;
    return !rule.shop || !!shop && (shop.id?.toLowerCase() === rule.shop || shopId(shop.name) === rule.shop);
  });
}

/** Invoke after the private owner check, with the full message rather than the first argument. */
export async function trackingCommand(
  store: Pick<Store, "put" | "drop">, meta: Meta, text: string, language: "he" | "en",
): Promise<Message | null> {
  const command = /^\/(track|untrack|tracking)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!command) return null;
  const action = command[1]!.toLowerCase();
  const raw = (command[2] ?? "").trim();
  const tracked = new Set(rules(meta));
  const say = (he: string, en: string) => language === "he" ? he : en;
  const lines: string[] = [];
  if (action === "untrack" && raw.toLowerCase() === "all") {
    await Promise.all([...tracked].map((name) => store.drop(PREFIX + name)));
    tracked.clear();
  } else if (action !== "tracking") {
    const rule = parse(raw);
    if (!rule) {
      lines.push(say("צריך קוד מוצר או מזהה חנות. דוגמאות", "Use a product code or a shop ID. Examples"));
    } else {
      const name = label(rule);
      if (action === "untrack") {
        if (tracked.delete(name)) await store.drop(PREFIX + name);
        else lines.push(say("המסנן לא נמצא.", "Filter not found."));
      } else if (!tracked.has(name)) {
        if (tracked.size >= LIMIT) lines.push(say("מכסת המסננים מלאה.", "Filter limit reached."));
        else {
          await store.put(PREFIX + name, "1");
          tracked.add(name);
        }
      }
    }
  }
  lines.push(tracked.size
    ? say("📡 התראות מלאי שתואמות לפחות אחד מהמסננים", "📡 Stock alerts matching any of these filters")
    : say("📡 ללא סינון נוסף של התראות מלאי", "📡 All eligible stock alerts"));
  for (const name of tracked) lines.push(`• <code>${escape(name)}</code>`);
  lines.push("", "<code>/track NT-01</code>", "<code>/track OP-19 case @oupi</code>", "<code>/track shop oupi</code>",
    "<code>/untrack NT-01</code> · <code>/untrack all</code>",
    say("אריזות", "Units") + " · box, case, blister, blister-case",
    say("המסננים חלים רק על מוצרים שהמערכת כבר מנטרת. המנויים הרגילים נשמרים.", "Filters apply only to monitored products. Regular subscriptions stay unchanged."));
  if (!meta.has(RADAR)) lines.push(say("להפעלת התראות המלאי", "Enable stock alerts") + " <code>/radar on</code>");
  return { text: lines.join("\n"), photo: null, buttons: [] };
}
