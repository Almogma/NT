import { followed } from "../mine";
import { newsSince } from "../news";
import { wanted } from "../watches";
import { newsCard } from "./news";
import { mountTelegram, telegramTab } from "./telegram";
import { copy } from "../actions";
import { HOT_TIERS } from "../agent";
import { changes } from "../activity";
import { changeRow } from "../cards";
import { CHANNELS, ITEM_KINDS, SECRETS_URL, WORKFLOW_URL, type ChannelName, type ItemKind } from "../cloud";
import { EDITIONS, offers, products, suppliers, type Language } from "../data";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, pick, t, term, tn } from "../i18n";
import { icon, type Icon } from "../icons";
import { countryName, kindName, languageName } from "../labels";
import { live } from "../live";
import { CURRENCIES, formatPrice } from "../money";
import { displayCurrency } from "../offers";
import { fits, saveSettings, settings } from "../notify";
import { deviceLine, showHere, state, subscribe, unsubscribe, type PushState } from "../push";
import { newRule, findMistakes, toSecret, type Rule } from "../rules";
import { openSheet } from "../sheet";
import { load, save } from "../store";
import { empty, header, kept, link, options, outside, params as current, rerender, section, tabs, toast, type View } from "../view";

const ICONS: Record<ChannelName, Icon> = { telegram: "telegram", discord: "discord", email: "mail", web_push: "bell" };
const SECRETS: Record<ChannelName, string[]> = {
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"],
  discord: ["DISCORD_WEBHOOK_URL"],
  email: ["EMAIL_ADDRESS", "EMAIL_PASSWORD"],
  web_push: ["WEB_PUSH"],
};
const LEAST = ["min_credibility", "min_reviews", "min_rating", "min_quantity"] as const;
const MOST = { min_credibility: 100, min_reviews: null, min_rating: 5, min_quantity: null } as const;
const ruleName = (r: Rule): string => r.name || t(r.id === "official" ? "alerts.rule.name.official" : "alerts.rule.name.default");

function describe(r: Rule): Html {
  const parts = [
    r.kinds.length ? list(r.kinds.map((k) => term("item", k))) : t("alerts.rule.kinds.all"),
    t(`alerts.rule.priority.${r.priority}`),
    ...r.products.map((id) => products.find((p) => p.id === id)).filter((p) => p !== undefined).map((p) => `${p.code ?? p.name}, ${languageName(p.language)}`),
    ...r.suppliers.map((id) => suppliers.find((s) => s.id === id)?.name ?? id),
    ...r.countries.map(countryName), ...r.languages.map(languageName), ...r.units.map(kindName),
    ...(r.max_price ? [`${t("alerts.rule.maxprice")} ${formatPrice(r.max_price)}`] : []),
    ...(r.max_premium != null ? [t("alerts.rule.maxpremium.tag", { n: r.max_premium })] : []),
    ...(r.min_premium_drop != null ? [t("alerts.rule.drop.tag", { n: r.min_premium_drop })] : []),
    ...(r.wholesale ? [t("alerts.rule.wholesale")] : []),
    ...(r.tiers ?? []).map((x) => t(`opp.tier.${x}`)),
    ...LEAST.filter((k) => r[k] != null).map((k) => `${t(`alerts.rule.${k}`)} ${formatNumber(r[k]!)}`),
    ...(r.ships_to_israel ? [t("hot.route.direct")] : []), ...(r.paypal ? [t("filter.paypal")] : []),
    ...r.channels.map((c) => t(`alerts.channel.${c}`)),
  ];
  return html`<p class="tags">${parts.map((p) => html`<span class="tag">${p}</span>`)}</p>`;
}

function rules(): Html {
  const now = settings();
  const wrong = findMistakes(now);
  const copied = load<string | null>("notifyCopied", null);
  const text = wrong.length ? null : toSecret(now);
  return html`
    ${section(
      t("alerts.tab.rules"),
      now.rules.length
        ? html`<ul class="rules">${now.rules.map((r, i) => html`<li class="${!r.enabled && "off"}">
            <div><h3>${ruleName(r)}</h3>${describe(r)}${live.feed.length > 0 && html`<p class="muted small-text">${tn("alerts.rule.matches", live.feed.filter((item) => fits(item, { ...r, enabled: true })).length)}</p>`}</div>
            <label class="toggle"><input type="checkbox" data-enable="${i}" ${r.enabled && "checked"} aria-label="${ruleName(r)}" /><span>${t(r.enabled ? "alerts.rule.on" : "alerts.rule.off")}</span></label>
            <button type="button" class="small" data-edit="${i}">${t("do.open")}</button>
          </li>`)}</ul>`
        : html`<p class="quiet">${t("alerts.rules.none")}</p>`,
    )}
    <p><button type="button" class="primary" data-new>${icon("plus")}${t("alerts.rule.new")}</button></p>
    ${section(t("alerts.quiet"), html`<div class="fields quiet-hours">
      <label class="check"><input type="checkbox" name="quiet" ${now.quiet && "checked"} />${t("alerts.quiet.on")}</label>
      ${now.quiet && html`
        <label>${t("alerts.quiet.from")}<input type="time" name="from" value="${now.quiet.from}" /></label>
        <label>${t("alerts.quiet.to")}<input type="time" name="to" value="${now.quiet.to}" /></label>
        <label class="check"><input type="checkbox" name="urgent" ${now.quiet.urgent_passes && "checked"} />${t("alerts.quiet.urgent")}</label>
        <p class="muted">${t("alerts.quiet.zone", { zone: now.quiet.timezone })}</p>`}
    </div>`)}
    ${section(t("alerts.apply"), html`<p>${t("alerts.apply.text")}</p>
      <p class="${text !== null && copied === text ? "ok" : "warn"}">${t(text === null ? "alerts.apply.wrong" : copied === null ? "alerts.apply.never" : copied === text ? "alerts.apply.same" : "alerts.apply.changed")}</p>
      <div class="actions"><button type="button" class="primary" data-copy-rules ${text === null && "disabled"}>${icon("copy")}${t("alerts.apply.copy")}</button>${outside(SECRETS_URL, html`${icon("link")}${t("alerts.apply.open")}`, "button")}</div>`)}
  `;
}

function channelStatus(name: ChannelName): Html {
  const c = live.channels.find((x) => x.channel === name);
  if (!c) return html`<p class="muted">${t("alerts.channel.unknown")}</p>`;
  if (!c.configured) return html`<p class="muted">${t("alerts.channel.off")}</p>`;
  if (c.last_error) return html`<p class="warn">${t("alerts.channel.error", { error: c.last_error })}</p>`;
  if (!c.last_sent_at && !c.last_test_at) return html`<p>${t("alerts.channel.ready")}</p>`;
  return html`<p class="ok">${[c.last_sent_at && t("alerts.channel.sent", { when: formatStamp(c.last_sent_at) }), c.last_test_at && t("alerts.channel.tested", { when: formatStamp(c.last_test_at) })].filter(Boolean).join(". ")}</p>`;
}

const channelsTab = (): Html => html`
  <p class="muted">${t("alerts.channels.lead")}</p>
  <ul class="channels">${CHANNELS.map((name) => html`<li class="channel">
    <div class="channel-head">${icon(ICONS[name])}<h2>${t(`alerts.channel.${name}`)}</h2></div>
    ${channelStatus(name)}
    <p>${t(`alerts.channel.${name}.how`)}</p>
    <p class="tags">${SECRETS[name].map((s) => html`<button type="button" class="small code-button" data-copy="${s}" title="${t("do.copy")}"><bdi>${s}</bdi>${icon("copy")}</button>`)}</p>
  </li>`)}</ul>
  <p class="actions">${outside(SECRETS_URL, html`${icon("link")}${t("alerts.apply.open")}`, "button")}</p>
  ${section(t("alerts.device"), html`<div data-device><p class="quiet">${t("alerts.device.checking")}</p></div>`)}
  ${section(t("alerts.test"), html`<p>${t("alerts.test.how")}</p><p>${outside(WORKFLOW_URL, html`${icon("link")}${t("alerts.test.open")}`, "button")}</p>`)}
`;

function history(): Html {
  const mine = newsSince("30").filter(wanted).slice(0, 30).map(newsCard).filter((c) => c !== null);
  const follows = followed("supplier").length + followed("product").length + followed("country").length > 0;
  const rows = changes.slice(0, 100).map((c) => changeRow(c)).filter((c) => c !== null);
  return html`
    ${section(t("alerts.mine"), mine.length ? html`<ul class="news-cards">${mine}</ul>` : html`<p class="quiet">${t(follows ? "alerts.mine.none" : "alerts.mine.follow")}</p>`, { text: t("nav.changes"), hash: "#/changes?since=30&mine=1" }, "open-block")}
    ${section(t("command.changes"), html`<p class="muted">${t("alerts.history.lead")}</p>${rows.length ? html`<ul class="changes">${rows}</ul>` : html`<p class="quiet">${t("alerts.history.none")}</p>`}`)}
    ${live.feed.length > 0 && section(t("alerts.history.found"), html`<ul class="changes">${live.feed.slice(0, 50).map((i) => html`<li class="change"><span class="change-art">${icon("bell")}</span><div><b>${term("item", i.kind)}</b>${outside(i.url, pick(i.title))}</div><time>${formatStamp(i.discovered_at)}</time></li>`)}</ul>`)}
  `;
}

function editRule(rule: Rule, index: number | null): void {
  const checks = (name: string, entries: [string, string][], chosen: string[]) =>
    html`<div class="checks">${entries.map(([value, label]) => html`<label><input type="checkbox" name="${name}" value="${value}" ${chosen.includes(value) && "checked"} />${label}</label>`)}</div>`;
  const group = (label: string, name: string, entries: [string, string][], chosen: string[], open = false) =>
    html`<details class="group" ${(open || chosen.length > 0) && "open"}><summary>${label}${chosen.length > 0 && html` <span class="tab-count">${chosen.length}</span>`}</summary>${checks(name, entries, chosen)}</details>`;
  const countries = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].toSorted((a, b) => countryName(a).localeCompare(countryName(b)));
  const sheet = openSheet(index === null ? t("alerts.rule.new") : t("alerts.rule.edit", { name: ruleName(rule) }), html`<form class="stack">
    <label>${t("alerts.rule.name")}<input name="name" value="${rule.name}" maxlength="80" placeholder="${t("alerts.rule.name.default")}" /></label>
    <p class="muted">${t("alerts.rule.none")}</p>
    ${group(t("alerts.rule.kinds"), "kinds", ITEM_KINDS.map((k): [string, string] => [k, term("item", k)]), rule.kinds, true)}
    ${group(t("alerts.rule.tiers"), "tiers", HOT_TIERS.map((x): [string, string] => [x, t(`opp.tier.${x}`)]), rule.tiers ?? [])}
    ${group(t("watch.products"), "products", products.map((p): [string, string] => [p.id, `${p.code ?? p.name}, ${languageName(p.language)}`]), rule.products)}
    ${group(t("alerts.rule.units"), "units", [...new Set(offers.map((o) => o.unit))].map((u): [string, string] => [u, kindName(u)]), rule.units)}
    ${group(t("filter.language"), "languages", EDITIONS.map((l): [string, string] => [l, languageName(l)]), rule.languages)}
    ${group(t("watch.countries"), "countries", countries.map((c): [string, string] => [c, countryName(c)]), rule.countries)}
    ${group(t("watch.suppliers"), "suppliers", suppliers.map((s): [string, string] => [s.id, s.name]), rule.suppliers)}
    ${group(t("alerts.rule.channels"), "channels", CHANNELS.map((c): [string, string] => [c, t(`alerts.channel.${c}`)]), rule.channels)}
    <div class="fields">
      <label>${t("alerts.rule.priority")}<select name="priority">${options(([1, 2, 3] as const).map((p): [string, string] => [String(p), t(`alerts.rule.priority.${p}`)]), String(rule.priority))}</select></label>
      <label>${t("alerts.rule.maxprice")}<span class="unit"><input type="number" name="max" min="0" step="0.01" inputmode="decimal" value="${rule.max_price?.amount}" /><select name="currency" aria-label="${t("calc.currency")}">${options(CURRENCIES.map((c): [string, string] => [c, c]), rule.max_price?.currency ?? "ILS")}</select></span></label>
      <label>${t("alerts.rule.maxpremium")}<span class="unit"><input type="number" name="premium" min="0" step="1" inputmode="decimal" value="${rule.max_premium}" />%</span><small>${t("alerts.rule.maxpremium.help")}</small></label>
      <label>${t("alerts.rule.drop")}<span class="unit"><input type="number" name="drop" min="0" step="1" inputmode="decimal" value="${rule.min_premium_drop}" /></span><small>${t("alerts.rule.drop.help")}</small></label>
      <label class="check"><input type="checkbox" name="wholesale" ${rule.wholesale && "checked"} />${t("alerts.rule.wholesale")}</label>
    </div>
    <fieldset class="stack"><legend>${t("alerts.rule.ranked")}</legend><p class="muted">${t("alerts.rule.ranked.help")}</p><div class="fields">
      ${LEAST.map((k) => html`<label>${t(`alerts.rule.${k}`)}<input type="number" name="${k}" min="${k === "min_credibility" ? 0 : 1}" max="${MOST[k]}" step="${k === "min_rating" ? 0.1 : 1}" inputmode="decimal" value="${rule[k]}" /></label>`)}
      <label class="check"><input type="checkbox" name="ships_to_israel" ${rule.ships_to_israel && "checked"} />${t("hot.route.direct")}</label>
      <label class="check"><input type="checkbox" name="paypal" ${rule.paypal && "checked"} />${t("filter.paypal")}</label></div></fieldset>
    <div class="actions sticky"><button type="button" class="primary" data-save>${t("do.save")}</button>${index !== null && html`<button type="button" class="danger" data-delete>${t("do.delete")}</button>`}</div>
  </form>`);
  sheet.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    const now = settings();
    if (button && "save" in button.dataset) {
      const data = new FormData(sheet.querySelector("form")!);
      const all = (name: string) => data.getAll(name).map(String);
      const max = Number(data.get("max"));
      const form = sheet.querySelector("form")!;
      if (!form.reportValidity()) return;
      const least = (name: string) => (data.get(name) ? Number(data.get(name)) : null);
      const next: Rule = {
        ...rule, id: rule.id || crypto.randomUUID(), name: String(data.get("name")).trim(),
        kinds: all("kinds") as ItemKind[], products: all("products"), suppliers: all("suppliers"), countries: all("countries"),
        languages: all("languages") as Language[], units: all("units"), channels: all("channels") as ChannelName[],
        priority: Number(data.get("priority")) as 1 | 2 | 3,
        // An empty field is off, while 0 means at the official price or below.
        max_premium: data.get("premium") === "" ? null : Number(data.get("premium")),
        min_premium_drop: Number(data.get("drop")) > 0 ? Number(data.get("drop")) : null,
        wholesale: data.has("wholesale"),
        tiers: all("tiers") as Rule["tiers"], ships_to_israel: data.has("ships_to_israel"), paypal: data.has("paypal"),
        min_credibility: least("min_credibility"), min_reviews: least("min_reviews"), min_rating: least("min_rating"), min_quantity: least("min_quantity"),
        max_price: max > 0 ? { amount: max, currency: String(data.get("currency")) } : null,
      };
      if (index === null) now.rules.push(next);
      else now.rules[index] = next;
      kept(saveSettings(now), "alerts.rule.saved");
      sheet.close();
      rerender();
    } else if (button && "delete" in button.dataset) {
      const [old] = now.rules.splice(index!, 1);
      kept(saveSettings(now));
      sheet.close();
      rerender();
      toast(t("alerts.rule.deleted"), { label: t("do.undo"), run: () => { const s = settings(); s.rules.splice(index!, 0, old!); saveSettings(s); rerender(); } });
    }
  });
}

async function drawDevice(box: HTMLElement): Promise<void> {
  const now: PushState = await state();
  const line = now === "on" ? await deviceLine() : null;
  box.innerHTML = String(html`<p class="${now === "on" ? "ok" : now === "off" ? "" : "warn"}">${t(`alerts.device.${now}`)}</p>
    ${now === "off" && html`<button type="button" class="primary" data-device-do="on">${icon("bell")}${t("alerts.device.enable")}</button>`}
    ${line && html`<div class="actions"><button type="button" class="primary" data-copy="${line}">${icon("copy")}${t("alerts.device.copy")}</button><button type="button" data-device-do="show">${t("alerts.device.show")}</button><button type="button" data-device-do="off">${t("alerts.device.disable")}</button></div><p class="fine">${t("alerts.device.show.help")}</p>`}`);
}

export const alertsView: View = {
  render(params) {
    const tab = params.has("bot") ? "telegram" : params.get("tab") ?? "";
    const view = (value: string, text: string) => ({ text, hash: link("alerts", new URLSearchParams(), { tab: value }), on: tab === value });
    return html`
      ${header(t("nav.alerts"), t("alerts.lead"))}
      ${tabs(t("alerts.tabs"), [view("", t("alerts.tab.rules")), view("telegram", t("tg.tab")), view("channels", t("alerts.tab.channels")), view("history", t("alerts.tab.history"))])}
      ${tab === "telegram" ? telegramTab(params) : tab === "channels" ? channelsTab() : tab === "history" ? history() : tab === "" ? rules() : empty(t("alerts.history.none"))}
    `;
  },
  mount(root) {
    const params = current();
    if (params.has("bot") || params.get("tab") === "telegram") return mountTelegram(root);
    const device = root.querySelector<HTMLElement>("[data-device]");
    if (device) void drawDevice(device);
    if (["product", "supplier", "name"].some((k) => params.has(k))) {
      forgetTarget();
      const product = params.get("product");
      const supplier = params.get("supplier");
      const one = (key: string) => (params.get(key) ? [params.get(key)!] : []);
      const max = Number(params.get("max"));
      editRule(newRule({
        name: params.get("name") ?? products.find((p) => p.id === product)?.name ?? suppliers.find((s) => s.id === supplier)?.name ?? "",
        products: product ? [product] : [], suppliers: supplier ? [supplier] : [],
        countries: one("country"), units: one("unit"), languages: one("language").filter((l): l is Language => EDITIONS.some((e) => e === l)),
        kinds: (params.get("kinds") ?? "").split(",").filter((k): k is ItemKind => (ITEM_KINDS as readonly string[]).includes(k)),
        max_premium: params.has("premium") ? Number(params.get("premium")) : null, max_price: max > 0 ? { amount: max, currency: displayCurrency() } : null,
        wholesale: params.has("wholesale"),
      }), null);
    }
    root.addEventListener("click", async (event) => {
      const button = (event.target as Element).closest<HTMLElement>("button");
      if (!button) return;
      const data = button.dataset;
      if ("new" in data) editRule(newRule(), null);
      else if (data.edit) editRule(settings().rules[Number(data.edit)]!, Number(data.edit));
      else if ("copyRules" in data) {
        const text = toSecret(settings());
        await copy(text);
        save("notifyCopied", text);
        rerender();
      } else if (data.deviceDo) {
        try {
          if (data.deviceDo === "on") await subscribe();
          else if (data.deviceDo === "off") await unsubscribe();
          else await showHere(t("app.name"), t("alerts.device.sample"));
        } catch {
          toast(t("alerts.device.failed"));
        }
        await drawDevice(device!);
      }
    });
    root.addEventListener("change", (event) => {
      const field = event.target as HTMLInputElement;
      const now = settings();
      if (field.dataset.enable) now.rules[Number(field.dataset.enable)]!.enabled = field.checked;
      else if (field.name === "quiet")
        now.quiet = field.checked ? { from: "23:00", to: "07:30", urgent_passes: true, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } : null;
      else if (now.quiet && field.name === "from") now.quiet.from = field.value;
      else if (now.quiet && field.name === "to") now.quiet.to = field.value;
      else if (now.quiet && field.name === "urgent") now.quiet.urgent_passes = field.checked;
      else return;
      kept(saveSettings(now));
      rerender();
    });
  },
};

/** The product in the address has done its job, and would open the form again on a reload. */
const forgetTarget = () => window.history.replaceState(null, "", "#/alerts");
