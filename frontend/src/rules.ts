import { CHANNELS, ITEM_KINDS, type ChannelName, type ItemKind } from "./cloud";
import type { Language } from "./data";

/** An item fits a rule when it passes every filter. An empty list lets everything pass. */
export interface Rule {
  id: string;
  name: string;
  enabled: boolean;
  kinds: ItemKind[];
  products: string[];
  suppliers: string[];
  countries: string[];
  languages: Language[];
  units: string[];
  /** Only items with a known price at or under this. Other currencies are converted. */
  max_price: { amount: number; currency: string } | null;
  /** Percent above Bandai's price: 25 for under 25% above, 0 for at or below it. */
  max_premium: number | null;
  /** Only when the premium fell by at least this many percentage points. */
  min_premium_drop: number | null;
  /** Only suppliers that sell wholesale. */
  wholesale: boolean;
  /** The least urgent level that still passes: 1 for urgent only, 3 for everything. */
  priority: 1 | 2 | 3;
  /** Empty for every channel that is set up. */
  channels: ChannelName[];
}
export interface Quiet {
  /** "HH:MM". The range may cross midnight. */
  from: string;
  to: string;
  urgent_passes: boolean;
  timezone: string;
}
export interface NotifySettings {
  version: 1;
  language: "en" | "he";
  quiet: Quiet | null;
  rules: Rule[];
}

/** What the backend does when NOTIFY_RULES is not set. */
export const defaultSettings = (language: "en" | "he"): NotifySettings => ({
  version: 1,
  language,
  quiet: null,
  rules: [newRule({ id: "default", priority: 2 })],
});

export const newRule = (values: Partial<Rule> = {}): Rule => ({
  id: "",
  name: "",
  enabled: true,
  kinds: [],
  products: [],
  suppliers: [],
  countries: [],
  languages: [],
  units: [],
  max_price: null,
  max_premium: null,
  min_premium_drop: null,
  wholesale: false,
  priority: 3,
  channels: [],
  ...values,
});

/** The fields that are wrong, as paths such as "rules.0.max_price". Empty when all is well. */
export function findMistakes({ version, language, quiet, rules }: NotifySettings): string[] {
  const wrong: string[] = [];
  const check = (ok: boolean, path: string) => void (ok || wrong.push(path));
  check(version === 1, "version");
  check(["en", "he"].includes(language), "language");
  if (quiet) {
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
    check(clock.test(quiet.from), "quiet.from");
    check(clock.test(quiet.to), "quiet.to");
    check(isTimeZone(quiet.timezone), "quiet.timezone");
  }
  rules.forEach((rule, index) => {
    const at = `rules.${index}`;
    check(rule.kinds.every((k) => ITEM_KINDS.includes(k)), `${at}.kinds`);
    check(rule.languages.every((l) => ["en", "ja"].includes(l)), `${at}.languages`);
    check(rule.channels.every((c) => CHANNELS.includes(c)), `${at}.channels`);
    check([1, 2, 3].includes(rule.priority), `${at}.priority`);
    const limit = rule.max_price;
    check(!limit || (limit.amount > 0 && /^[A-Z]{3}$/.test(limit.currency)), `${at}.max_price`);
    check(rule.max_premium == null || Number.isFinite(rule.max_premium), `${at}.max_premium`);
    check(rule.min_premium_drop == null || rule.min_premium_drop > 0, `${at}.min_premium_drop`);
  });
  return wrong;
}

function isTimeZone(name: string): boolean {
  try {
    return Boolean(name && new Intl.DateTimeFormat("en", { timeZone: name }));
  } catch {
    return false;
  }
}

/** The text to save as the NOTIFY_RULES secret. */
export function toSecret(settings: NotifySettings): string {
  const wrong = findMistakes(settings);
  if (wrong.length) throw new Error(`Not valid: ${wrong.join(", ")}`);
  return JSON.stringify(settings);
}
