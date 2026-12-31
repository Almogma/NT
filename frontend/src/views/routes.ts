/** The same purchase on each way to Israel, side by side. The sums are in routes.ts; the shop's items come from the calculator. */
import { draft, setDraft, type Draft } from "../assumptions";
import { offerName } from "../cards";
import { forwarders, importRules, offers, productById, supplierById, type Money, type Offer } from "../data";
import { html, type Html } from "../html";
import { formatNumber, list, own, t } from "../i18n";
import { icon } from "../icons";
import { CURRENCIES, formatMoney, priceText, rates, showPrice } from "../money";
import { offerKey } from "../offers";
import { routeCost, compareRoutes, COST_PARTS, plansOf, warehousesOf, type CostPart, type CostPartKey, type ForwarderChoice, type Purchase, type Route, type RouteCost, type RouteOptions } from "../routes";
import { load, save } from "../store";
import { kept, options, section, sourceLink } from "../view";

type Shop = { parcels: number | null; domestic: Money | null; direct: Money | null };
interface Setup {
  purpose: RouteOptions["purpose"];
  insured: boolean;
  carrier: string | null;
  storageDays: number | null;
  /** What each shop quoted, by the id of its order. */
  shops: Record<string, Shop>;
  through: { key: string; id: string; name: string; plan: string | null; warehouse: string | null }[];
  /** The user's own amounts, in shekels, by route and part. */
  mine: Record<string, Partial<Record<CostPartKey, number>>>;
}
const OWN = "own";
const setup = (): Setup => ({
  purpose: "personal", insured: false, carrier: null, storageDays: null, shops: {}, mine: {},
  through: [{ key: "first", id: "planet-express", name: "", plan: null, warehouse: null }],
  ...load<Partial<Setup>>("routes", {}),
});
const shopOf = (s: Setup, id: string): Shop => s.shops[id] ?? { parcels: null, domestic: null, direct: null };
const listing = (key: string | undefined): Offer | undefined => offers.find((o) => offerKey(o) === key);

/** The calculator's items as one order for each shop. Items typed by hand count as one shop. */
export function purchasesOf(s: Pick<Setup, "shops">, all = draft.lines): Purchase[] {
  const groups = Map.groupBy(all, (l) => listing(l.offer)?.supplier ?? OWN);
  return [...groups].map(([id, lines]) => {
    const { parcels, domestic, direct } = s.shops[id] ?? { parcels: null, domestic: null, direct: null };
    const quote = (price: Money | null) => price && { price, source: null };
    return {
      id, supplier: id === OWN ? null : id, parcels, domesticShipping: quote(domestic), directShipping: quote(direct),
      lines: lines.map((l) => ({ ...l, product: listing(l.offer)?.product ?? null, unit: listing(l.offer)?.unit ?? null })),
    };
  });
}

const choice = (x: Setup["through"][number]): ForwarderChoice =>
  forwarders.find((f) => f.id === x.id) ?? { id: OWN, name: x.name || t("routes.forwarder"), ships_to_israel: null, tariff: [] };

const overridesOf = (s: Setup, id: string): Route["overrides"] => Object.fromEntries(Object.entries(s.mine[id] ?? {}).map(([key, amount]) => [key, { amount: amount!, currency: "ILS" }]));
const optionsOf = (s: Setup, d: Draft): RouteOptions => ({
  purpose: s.purpose, insured: s.insured, carrier: s.carrier, storageDays: s.storageDays,
  paymentFeePercent: d.paymentFeePercent, conversionFeePercent: d.conversionFeePercent, dutyPercent: d.dutyPercent,
});
/** One order straight to Israel, as the calculator shows it. It is the first of the routes here, so the two pages always agree. */
export function orderCost(d: Draft, shipping = d.shipping): RouteCost | null {
  const s = setup();
  return routeCost(purchasesOf(s, d.lines), { id: "direct", kind: "direct", overrides: { ...overridesOf(s, "direct"), ...(shipping && { international_shipping: shipping }) } }, optionsOf(s, d), rates());
}
/** The same choice of a carrier on both pages. */
export const carrierSelect = (): Html => html`<label>${t("routes.carrier")}<select name="carrier" data-set="carrier">${options([["", t("routes.carrier.none")], ...carriers.map((c): [string, string] => [c, c.toUpperCase()])], setup().carrier ?? "")}</select></label>`;
export const setCarrier = (carrier: string): boolean => save("routes", { ...setup(), carrier: carrier || null });

function routesFor(s: Setup, purchases: Purchase[]): Route[] {
  const overrides = (id: string) => overridesOf(s, id);
  const found: Route[] = [{ id: "direct", kind: "direct", overrides: overrides("direct") }];
  for (const x of s.through) {
    const same = { forwarder: choice(x), plan: x.plan, warehouse: x.warehouse };
    const id = `${x.key}-${x.id}`;
    found.push({ id, kind: "forwarder", overrides: overrides(id), ...same });
    // One order is one shipment either way.
    if (purchases.length > 1) found.push({ id: `${id}-all`, kind: "consolidated", overrides: overrides(`${id}-all`), ...same });
  }
  return found;
}
const nameOf = (route: Route, many: boolean): string =>
  route.kind === "direct" ? t("routes.name.direct") : t(route.kind === "consolidated" ? "routes.name.combined" : many ? "routes.name.apart" : "routes.name.forwarder", { name: route.forwarder.name });

const ils = (n: number): string => formatMoney(Math.round(n), "ILS");
const atLeast = (n: number, complete: boolean): string => (complete ? ils(n) : t("routes.atleast", { amount: ils(n) }));

const partRow = (p: CostPart): Html => html`<li class="cost-part part-${p.status}">
  <div><span>${t(`route.part.${p.key}`)}</span><b>${p.ils === null ? "–" : atLeast(p.ils, p.status !== "missing")}</b><small class="part-state">${t(`route.status.${p.status}`)}</small></div>
  ${p.original && html`<p class="fine">${t("routes.was", { amount: p.original.ils === null ? t("route.status.missing") : ils(p.original.ils) })}</p>`}
  ${p.reasons.map((r) => html`<p class="fine">${t(`route.reason.${r}`)}</p>`)}${p.sources.map((s) => sourceLink(s))}</li>`;

function routeCard(r: RouteCost, s: Setup, many: boolean, cheapest: boolean): Html {
  const mine = s.mine[r.route.id] ?? {};
  // Parts that cost nothing on this route only make the list longer.
  const shown = r.parts.filter((p) => p.ils !== 0 || p.status !== "known" || p.original);
  const editable = COST_PARTS.filter((k) => k !== "goods" && (r.route.kind !== "direct" || !["sales_tax", "domestic_shipping", "transit_import", "forwarding", "warehouse", "consolidation"].includes(k)));
  const name = nameOf(r.route, many);
  return html`<li class="route card ${cheapest && "route-best"}"><div class="card-body">
    <p class="tags">${cheapest && html`<span class="tag strong">${icon("star")}${t("routes.cheapest")}</span>`}${r.warnings.map((w) => html`<span class="tag urgent">${t(`route.warning.${w}`)}</span>`)}</p>
    <h3 class="card-title">${name}</h3>
    <p class="route-total"><small>${t(r.complete ? "routes.total" : "routes.known")}</small><strong>${atLeast(r.total, r.complete)}</strong></p>
    <dl class="facts tight">
      ${r.perBox !== null && html`<div><dt>${t("routes.perbox")}</dt><dd>${atLeast(r.perBox, r.complete)}</dd></div>`}
      ${r.perCase !== null && html`<div><dt>${t("routes.percase")}</dt><dd>${atLeast(r.perCase, r.complete)}</dd></div>`}
      <div><dt>${t("routes.shipments")}</dt><dd>${formatNumber(r.shipments)}</dd></div></dl>
    ${r.missing.length > 0 && html`<p class="warn">${icon("question")}<span>${t("routes.missing", { parts: list(r.missing.map((k) => t(`route.part.${k}`))) })}</span></p>`}
    <details class="card-details" data-keep="${r.route.id}:parts"><summary>${t("routes.parts")}</summary><ul class="cost-parts">${shown.map(partRow)}</ul></details>
    <details class="card-details" data-keep="${r.route.id}:mine"><summary>${t("routes.mine")}</summary><p class="fine">${t("routes.mine.hint")}</p>
      <div class="mine-grid">${editable.map((k) => html`<label>${t(`route.part.${k}`)}<input type="number" inputmode="decimal" min="0" step="any" data-mine="${r.route.id}:${k}" value="${mine[k]}" placeholder="${t("unknown")}" /></label>`)}</div></details>
  </div></li>`;
}

function result(s: Setup): Html {
  const purchases = purchasesOf(s);
  if (!purchases.length) return html`<p class="quiet">${t("routes.items.none")}</p>`;
  const all = compareRoutes(purchases, routesFor(s, purchases), optionsOf(s, draft), rates());
  if (!all) return html`<p class="warn">${t("routes.norate")} <a href="#/calculator">${t("calc.rates")}</a></p>`;
  return html`${!all.cheapest && html`<p class="notice">${t("routes.cheapest.none")}</p>`}<ul class="routes">${all.routes.map((r) => routeCard(r, s, purchases.length > 1, r === all.cheapest))}</ul>`;
}

const money = (label: string, name: string, value: Money | null, fallback: string, hint?: string): Html => html`<label>${label}<span class="unit"><input type="number" inputmode="decimal" min="0" step="any" data-shop="${name}:amount" value="${value?.amount}" placeholder="${t("unknown")}" /><select data-shop="${name}:currency" aria-label="${label}, ${t("calc.currency")}">${options(CURRENCIES.map((c): [string, string] => [c, c]), value?.currency ?? fallback)}</select></span>${hint && html`<small>${hint}</small>`}</label>`;

function items(s: Setup): Html {
  const listed = offers.filter((o) => o.price);
  return html`${purchasesOf(s).map((p) => {
    const store = p.supplier ? supplierById.get(p.supplier) : undefined;
    const shop = shopOf(s, p.id);
    const fallback = p.lines[0]!.price.currency;
    const rate = store?.shipping.israel_rate;
    const places = draft.lines.flatMap((l, i) => ((listing(l.offer)?.supplier ?? OWN) === p.id ? [i] : []));
    return html`<fieldset class="shop-order"><legend>${store ? html`<a href="#/suppliers?id=${store.id}">${store.name}</a>` : t("routes.own.shop")}</legend>
      <ul class="plain">${p.lines.map((l, j) => {
        const i = places[j]!;
        return html`<li><span>${l.label} <small class="muted">${showPrice(l.price)}</small></span><input type="number" min="1" step="1" inputmode="numeric" data-count="${i}" value="${l.quantity}" aria-label="${t("routes.quantity", { item: l.label })}" /><button type="button" class="icon-only small" data-off="${i}" aria-label="${t("calc.remove", { name: l.label })}" title="${t("calc.remove", { name: l.label })}">${icon("cross")}</button></li>`;
      })}</ul>
      <div class="fields"><label>${t("routes.parcels")}<input type="number" min="1" step="1" inputmode="numeric" data-shop="${p.id}:parcels" value="${shop.parcels}" placeholder="${t("unknown")}" /></label>
        ${money(t("routes.direct"), `${p.id}:direct`, shop.direct, fallback, rate ? `${t("routes.rate")}: ${priceText(rate.price)}` : undefined)}
        ${money(t("routes.domestic"), `${p.id}:domestic`, shop.domestic, fallback)}</div></fieldset>`;
  })}
  <div class="add"><label>${t("calc.add")}<select data-route-offer>${options([["", t("calc.add.choose")], ...listed.map((o): [string, string] => [offerKey(o), `${offerName(productById.get(o.product)!, o.unit, o)}, ${supplierById.get(o.supplier)!.name}, ${priceText(o.price!)}`])], "")}</select></label></div>
  <p class="fine">${t("routes.private")}</p>`;
}

const carriers = [...new Set(importRules.map((r) => r.carrier).filter((c) => c !== null && !forwarders.some((f) => f.id === c)))] as string[];
const terms = (s: Setup): Html => html`<div class="fields">
  <label>${t("routes.purpose")}<select data-set="purpose">${options((["personal", "resale"] as const).map((p): [string, string] => [p, t(`routes.purpose.${p}`)]), s.purpose)}</select></label>
  ${carrierSelect()}
  <label>${t("routes.storage")}<input type="number" min="0" step="1" inputmode="numeric" data-set="storageDays" value="${s.storageDays}" placeholder="${t("unknown")}" /></label>
  ${(["paymentFeePercent", "conversionFeePercent", "dutyPercent"] as const).map((k) => html`<label>${t(({ paymentFeePercent: "calc.payment", conversionFeePercent: "calc.conversion", dutyPercent: "calc.duty" } as const)[k])}<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.1" data-percent="${k}" value="${draft[k]}" placeholder="${t("unknown")}" />%</span></label>`)}
  <label class="check"><input type="checkbox" data-set="insured" ${s.insured && "checked"} />${t("routes.insured")}</label></div>`;

const sorted = forwarders.toSorted((a, b) => Number(Boolean(b.tariff?.length)) - Number(Boolean(a.tariff?.length)) || a.name.localeCompare(b.name));
const MOST = 3;
function warehouses(s: Setup): Html {
  return html`${s.through.map((x, i) => {
    const f = choice(x);
    const pick = (what: "plan" | "warehouse", all: string[]) => all.length > 0 && html`<label>${t(`routes.${what}`)}<select data-through="${i}:${what}">${options([["", t("routes.choose")], ...all.map((v): [string, string] => [v, v])], x[what] ?? "")}</select></label>`;
    return html`<div class="fields through"><label>${t("routes.forwarder")}<select data-through="${i}:id">${options([...sorted.map((y): [string, string] => [y.id, y.name]), [OWN, t("routes.forwarder.own")]], x.id)}</select></label>
      ${x.id === OWN && html`<label>${t("product.name")}<input data-through="${i}:name" value="${x.name}" /></label>`}${pick("plan", plansOf(f))}${pick("warehouse", warehousesOf(f))}
      <button type="button" class="small" data-leave="${i}" aria-label="${t("routes.remove", { name: f.name })}">${icon("cross")}${t("do.remove")}</button></div>`;
  })}
  ${s.through.length < MOST && html`<button type="button" class="small" data-through-add>${icon("plus")}${t("routes.forwarder.add")}</button>`}`;
}

export function routesPage(): Html {
  const s = setup();
  return html`<p class="muted">${t("routes.lead")}</p>
    ${section(t("routes.items"), html`<div data-part="items">${items(s)}</div>`, { text: t("routes.items.edit"), hash: "#/calculator" })}
    <div class="split even">
      ${section(t("routes.terms"), html`<div data-part="terms">${terms(s)}</div>`)}
      ${section(t("routes.forwarders"), html`<div data-part="warehouses">${warehouses(s)}</div>`, { text: t("routes.forwarders.all"), hash: "#/map?tab=forwarders" })}
    </div>
    ${section(t("routes.result"), html`<div data-part="result">${result(s)}</div>`, null, "open-block")}
    <details class="block"><summary>${t("routes.rules")}</summary><ul class="claims">${importRules.map((r) => html`<li>${own(r)} ${sourceLink(r)}</li>`)}</ul></details>`;
}

const PARTS = { items, warehouses, result };
export function mountRoutes(root: HTMLElement): void {
  /** Draws again without losing the open panels or the field someone has just moved to. */
  const draw = (s: Setup, ...which: (keyof typeof PARTS)[]) => {
    const open = [...root.querySelectorAll<HTMLElement>("details[data-keep][open]")].map((d) => d.dataset.keep!);
    const active = document.activeElement as HTMLElement | null;
    const mark = active && Object.entries(active.dataset)[0];
    for (const part of which) root.querySelector(`[data-part="${part}"]`)!.innerHTML = String(PARTS[part](s));
    for (const d of root.querySelectorAll<HTMLDetailsElement>("details[data-keep]")) d.open = open.includes(d.dataset.keep!);
    if (mark && !active.isConnected) {
      const name = mark[0].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      root.querySelector<HTMLElement>(`[data-${name}="${CSS.escape(mark[1]!)}"]`)?.focus({ preventScroll: true });
    }
  };
  const number = (field: HTMLInputElement): number | null => (field.value === "" ? null : Math.max(Number(field.value), 0));

  root.addEventListener("change", (event) => {
    const field = event.target as HTMLInputElement;
    const data = field.dataset;
    const s = setup();
    const store = (...which: (keyof typeof PARTS)[]) => {
      kept(save("routes", s));
      draw(s, ...which);
    };
    if (data.mine) {
      const at = data.mine.lastIndexOf(":");
      const [route, part] = [data.mine.slice(0, at), data.mine.slice(at + 1) as CostPartKey];
      const mine = { ...s.mine[route] };
      const amount = number(field);
      if (amount === null) delete mine[part];
      else mine[part] = amount;
      s.mine[route] = mine;
      store("result");
    } else if (data.shop) {
      const [id, what, side] = data.shop.split(":") as [string, "parcels" | "direct" | "domestic", string | undefined];
      const shop = { ...shopOf(s, id) };
      if (what === "parcels") shop.parcels = number(field) || null;
      else {
        const [amount, currency] = (["amount", "currency"] as const).map((x) => root.querySelector<HTMLInputElement>(`[data-shop="${CSS.escape(`${id}:${what}:${x}`)}"]`)!);
        const value = number(amount!);
        if (value === null && side === "currency") return;
        shop[what] = value === null ? null : { amount: value, currency: currency!.value };
      }
      s.shops[id] = shop;
      store("result");
    } else if (data.set) {
      if (data.set === "purpose") s.purpose = field.value as Setup["purpose"];
      else if (data.set === "carrier") s.carrier = field.value || null;
      else if (data.set === "storageDays") s.storageDays = number(field);
      else s.insured = field.checked;
      store("result");
    } else if (data.percent) {
      kept(setDraft({ ...draft, [data.percent]: number(field) }));
      draw(s, "result");
    } else if (data.count) {
      const line = draft.lines[Number(data.count)]!;
      line.quantity = Math.max(Math.round(number(field) ?? 1), 1);
      field.value = String(line.quantity);
      kept(setDraft(draft));
      draw(s, "result");
    } else if (data.through) {
      const [i, what] = data.through.split(":") as [string, "id" | "name" | "plan" | "warehouse"];
      const x = s.through[Number(i)]!;
      if (what === "id") Object.assign(x, { id: field.value, plan: null, warehouse: null });
      else if (what === "name") x.name = field.value.trim();
      else x[what] = field.value || null;
      store("warehouses", "result");
    } else if ("routeOffer" in data && field.value) {
      const o = listing(field.value)!;
      draft.lines.push({ label: `${offerName(productById.get(o.product)!, o.unit, o)}, ${supplierById.get(o.supplier)!.name}`, quantity: 1, price: o.price!, offer: offerKey(o) });
      kept(setDraft(draft));
      draw(s, "items", "result");
    }
  });
  root.addEventListener("click", (event) => {
    const data = (event.target as Element).closest<HTMLElement>("button")?.dataset;
    if (!data) return;
    const s = setup();
    if (data.off) {
      draft.lines.splice(Number(data.off), 1);
      kept(setDraft(draft));
      draw(s, "items", "result");
    } else if (data.leave) {
      s.through.splice(Number(data.leave), 1);
      kept(save("routes", s));
      draw(s, "warehouses", "result");
    } else if ("throughAdd" in data) {
      const next = sorted.find((f) => !s.through.some((x) => x.id === f.id))!;
      s.through.push({ key: crypto.randomUUID().slice(0, 8), id: next.id, name: "", plan: null, warehouse: null });
      kept(save("routes", s));
      draw(s, "warehouses", "result");
    }
  });
}
