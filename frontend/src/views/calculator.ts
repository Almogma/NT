import { blank, draft, setDraft, type Draft } from "../assumptions";
import { offerName } from "../cards";
import { mainProduct, offers, productById, supplierById, type Money, type Offer } from "../data";
import { formatDate } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, list, locale, t, tn, type Key } from "../i18n";
import { icon } from "../icons";
import { languageName } from "../labels";
import { disputeWindow, paymentPlan, type Line } from "../landed";
import { convert, CURRENCIES, formatMoney, overrides, priceText, rates, refreshRates, setOverride } from "../money";
import { offerKey } from "../offers";
import { measure, asOfferLike, premiumBadge, premiumDetails } from "../premiums";
import { load, save } from "../store";
import { download, header, kept, link, options, outside, params as current, rerender, tabs, toast, toCsv, type View } from "../view";
import { budgetPage } from "./budget";
import { gapsIn, vatPercent, type CostPartKey, type RouteCost } from "../ways";
import { carrierSelect, mountRoutes, orderCost, routesPage, setCarrier } from "./routes";

const scenarios = (): Record<string, Partial<Draft>> => load("scenarios", {});
const units = (d: Pick<Draft, "lines">): number => d.lines.reduce((sum, l) => sum + l.quantity, 0);
const partsText = (cost: RouteCost): string => list(gapsIn(cost.parts).map((p) => t(`route.part.${p.key}`)));
/** What several parts come to together. Null when nothing of them is known. */
function partSum(cost: RouteCost, ...keys: CostPartKey[]): number | null {
  const known = cost.parts.flatMap((p) => (keys.includes(p.key) && p.ils !== null ? [p.ils] : []));
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}
const PARTS = [["calc.goods", "goods"], ["calc.shipping", "international_shipping"], ["routes.insured", "insurance"], ["calc.fees", "payment_fee", "conversion_fee"], ["calc.duty", "duty"], ["calc.vat", "vat"], ["route.part.clearance", "clearance"]] as const;
const rowsOf = (cost: RouteCost): [string, number | null][] => PARTS.filter(([, first]) => first !== "insurance" || !cost.parts.some((p) => p.key === "insurance" && p.status === "known")).map(([label, ...keys]) => [t(label), partSum(cost, ...keys)]);

function lineFromOffer(offer: Offer | undefined): Line | null {
  if (!offer?.price) return null;
  return { label: `${offerName(productById.get(offer.product)!, offer.unit, offer)}, ${supplierById.get(offer.supplier)!.name}`, quantity: 1, price: offer.price, offer: offerKey(offer) };
}

const currencyOptions = (selected: string) => options(CURRENCIES.map((c): [string, string] => [c, c]), selected);

/** Each listed item against its official price, at the price entered above. */
function against(): Html | null {
  const rows = draft.lines.flatMap((line) => {
    const offer = offers.find((o) => offerKey(o) === line.offer);
    return offer ? [{ line, result: measure({ ...asOfferLike(offer), price: line.price }) }] : [];
  });
  if (!rows.length) return null;
  return html`<h3>${t("msrp.tab")}</h3><ul class="plain">${rows.map(({ line, result: p }) => html`<li>${line.label} ${premiumBadge(p)} ${premiumDetails(p)}</li>`)}</ul>`;
}

function result(): Html {
  if (!draft.lines.length) return html`<p class="quiet">${t("calc.empty")}</p>`;
  const table = rates();
  const cost = orderCost(draft);
  if (!cost) return html`<p class="warn">${t("calc.norate")}</p>`;
  const usd = (ils: number) => convert({ amount: ils, currency: "ILS" }, "USD", table);
  const line = (label: string, value: number | null, className = "", least = false) => {
    const dollars = value === null ? null : usd(value);
    const sum = (amount: number, currency: string) => (least ? t("routes.atleast", { amount: formatMoney(amount, currency) }) : formatMoney(amount, currency));
    return html`<tr class="${className}">
      <th scope="row">${label}</th>
      <td class="num">${value === null ? t("unknown") : sum(value, "ILS")}</td>
      <td class="num">${dollars === null ? "" : sum(dollars, "USD")}</td>
    </tr>`;
  };
  const n = units(draft);
  const byCurrency = Object.entries(Object.groupBy(draft.lines, (l) => l.price.currency)).map(([currency, group]) =>
    formatMoney(group!.reduce((sum, l) => sum + l.price.amount * l.quantity, 0), currency),
  );
  const plan = draft.depositPercent !== null && paymentPlan(partSum(cost, "goods")!, draft.depositPercent, draft.rateShiftPercent);
  return html`
    <table class="result">
      <thead><tr><th><span class="sr">${t("calc.part")}</span></th><th class="num">ILS</th><th class="num">USD</th></tr></thead>
      <tbody>
        ${rowsOf(cost).map(([label, value]) => line(label, value))}
        ${line(t(cost.complete ? "calc.total" : "calc.total.sofar"), cost.total, "total")}
        ${n > 1 && line(t("calc.each"), cost.total / n, "", !cost.complete)}
      </tbody>
    </table>
    <p class="fine">${t("calc.original", { amounts: byCurrency.join(" + ") })}</p>
    ${against()}
    ${plan && html`<table class="result plan"><caption>${t("calc.deposit")}</caption><tbody>${line(t("calc.deposit.now"), plan.deposit)}${line(t("calc.deposit.later"), plan.balance)}${line(t("calc.deposit.worst", { n: draft.rateShiftPercent }), plan.worst)}</tbody></table>`}
    ${!cost.complete && html`<p class="warn">${t("calc.missing", { parts: partsText(cost) })}</p>`}
    ${cost.warnings.map((w) => html`<p class="warn">${t(`route.warning.${w}`)}</p>`)}
  `;
}

function dispute(): Html {
  const { endsOn, spareDays } = disputeWindow(draft.payOn, draft.expectedOn);
  return spareDays < 0
    ? html`<p class="warn">${t("calc.dispute.closes", { date: formatDate(endsOn), n: -spareDays })}</p>`
    : html`<p class="ok">${t("calc.dispute.open", { date: formatDate(endsOn), n: spareDays })}</p>`;
}

const percent = (name: "paymentFeePercent" | "conversionFeePercent" | "dutyPercent" | "depositPercent" | "rateShiftPercent", label: Key, hint: Key) =>
  html`<label>${t(label)}<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.1" name="${name}" value="${draft[name]}" placeholder="${t("unknown")}" />%</span><small>${t(hint)}</small></label>`;

const lines = (): Html => html`${draft.lines.map(
  (l, i) => html`<li>
    <label>${t("calc.item")}<input name="label" data-line="${i}" value="${l.label}" /></label>
    <label>${t("calc.quantity")}<input type="number" inputmode="numeric" min="1" step="1" name="quantity" data-line="${i}" value="${l.quantity}" /></label>
    <label>${t("calc.unitprice")}<input type="number" inputmode="decimal" min="0" step="0.01" name="amount" data-line="${i}" value="${l.price.amount}" /></label>
    <label>${t("calc.currency")}<select name="currency" data-line="${i}">${currencyOptions(l.price.currency)}</select></label>
    <button type="button" data-remove="${i}" aria-label="${t("calc.remove", { name: l.label })}">${t("do.remove")}</button>
  </li>`,
)}`;

const shippingRows = (): Html => html`${draft.shippingOptions.map(
  (o, i) => html`<li>
    <label>${t("calc.options.name")}<input name="name" data-option="${i}" value="${o.name}" /></label>
    <label>${t("calc.options.price")}<input type="number" inputmode="decimal" min="0" step="0.01" name="amount" data-option="${i}" value="${o.price.amount}" /></label>
    <label>${t("calc.currency")}<select name="currency" data-option="${i}">${currencyOptions(o.price.currency)}</select></label>
    <output data-option-total="${i}">${optionTotal(i)}</output>
    <button type="button" data-use="${i}">${t("calc.options.use")}</button>
    <button type="button" data-drop="${i}" class="icon-only" aria-label="${t("calc.remove", { name: o.name })}">${icon("cross")}</button>
  </li>`,
)}`;

const atLeast = (cost: RouteCost, ils: number): string => (cost.complete ? formatMoney(ils, "ILS") : t("routes.atleast", { amount: formatMoney(ils, "ILS") }));

function optionTotal(index: number): string {
  const cost = draft.lines.length ? orderCost(draft, draft.shippingOptions[index]!.price) : null;
  return cost ? atLeast(cost, Math.round(cost.total)) : "–";
}

function rateRows(): Html {
  const table = rates();
  const used = new Set(["USD", ...draft.lines.map((l) => l.price.currency), ...draft.shippingOptions.map((o) => o.price.currency), draft.shipping?.currency ?? "USD"]);
  used.delete("ILS");
  return html`${[...used].map(
    (c) => html`<label>${t("calc.rates.one", { code: c })}<input type="number" inputmode="decimal" min="0" step="any" data-rate="${c}" value="${overrides[c]}" placeholder="${table?.ilsPer[c]?.toFixed(4) ?? t("calc.rates.norate")}" /></label>`,
  )}`;
}

function rateNote(): string {
  const table = rates();
  return table?.date ? t("calc.rates.note", { source: table.source, date: formatDate(table.date) }) : t("calc.rates.none");
}

function saved(): Html | null {
  const entries = Object.entries(scenarios());
  if (!entries.length) return null;
  const rows = entries.map(([name, stored]) => {
    const scenario = { ...blank(), ...stored };
    const cost = orderCost(scenario);
    return { name, cost, each: cost ? cost.total / Math.max(units(scenario), 1) : null };
  });
  // A gap makes a sum look low, so only full sums are compared.
  const whole = rows.filter((r) => r.cost?.complete);
  const best = Math.min(...whole.map((r) => r.each!));
  return html`<h2>${t("calc.saved.title")}</h2>
    <ul class="scenarios">${rows.map(
      ({ name, cost, each }) => html`<li>
        <div><b>${name}</b><span>${cost ? atLeast(cost, cost.total) : t("calc.rates.norate")}${each !== null && html` (${t("calc.each")}: ${atLeast(cost!, Math.round(each))})`}</span>
          ${cost && !cost.complete && html`<span class="muted">${t("calc.saved.missing", { parts: partsText(cost) })}</span>`}
          ${rows.length > 1 && cost?.complete && each === best && html`<span class="tag strong">${t("calc.saved.best")}</span>`}</div>
        <button type="button" class="small" data-open="${name}">${t("do.open")}</button>
        <button type="button" class="small" data-delete="${name}" aria-label="${t("calc.delete", { name })}">${t("do.delete")}</button>
      </li>`,
    )}</ul>`;
}

export const calculatorView: View = {
  render(params) {
    const listed = offers.filter((o) => o.price);
    const routes = params.get("view") === "routes";
    const budget = params.get("view") === "budget";
    const top = html`${header(t("calc.title"), t("calc.lead"))}
      ${tabs(t("calc.view"), [{ text: t("calc.view.order"), hash: "#/calculator", on: !routes && !budget }, { text: t("calc.view.routes"), hash: "#/calculator?view=routes", on: routes }, { text: t("budget.tab"), hash: "#/calculator?view=budget", on: budget }])}`;
    if (routes) return html`${top}${routesPage()}`;
    if (budget) return html`${top}${budgetPage(params)}`;
    return html`
      ${top}
      <div class="calculator">
        <div>
          <section class="block">
            <h2>${t("calc.items")}</h2>
            <ul class="lines" data-lines>${lines()}</ul>
            <div class="add">
              <label>${t("calc.add")}<select data-add-offer>${options([["", t("calc.add.choose")], ...listed.map((o): [string, string] => [offerKey(o), `${lineFromOffer(o)!.label}, ${languageName(productById.get(o.product)!.language)}, ${priceText(o.price!)}`])], "")}</select></label>
              <button type="button" data-add-blank>${icon("plus")}${t("calc.add.own")}</button>
            </div>
          </section>
          <section class="block">
            <h2>${t("calc.costs")}</h2>
            <form class="fields" data-fields>
              <label>${t("calc.shipping")}<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.01" name="shippingAmount" value="${draft.shipping?.amount}" placeholder="${t("unknown")}" /><select name="shippingCurrency" aria-label="${t("calc.shipping.currency")}">${currencyOptions(draft.shipping?.currency ?? "USD")}</select></span><small>${t("calc.shipping.hint")}</small></label>
              ${percent("paymentFeePercent", "calc.payment", "calc.payment.hint")}
              ${percent("conversionFeePercent", "calc.conversion", "calc.conversion.hint")}
              ${percent("dutyPercent", "calc.duty", "calc.duty.hint")}
              ${carrierSelect()}
            </form>
            <p class="fine">${t("calc.vat.rule", { n: vatPercent() })}</p>
            <h3>${t("calc.options")}</h3>
            <p class="fine">${t("calc.options.hint")}</p>
            <ul class="lines options" data-options>${shippingRows()}</ul>
            <button type="button" data-add-option>${icon("plus")}${t("calc.options.add")}</button>
          </section>
          <section class="block">
            <h2>${t("calc.deposit")}</h2>
            <form class="fields" data-fields>
              ${percent("depositPercent", "calc.deposit.percent", "calc.deposit.hint")}
              ${percent("rateShiftPercent", "calc.shift", "calc.shift.hint")}
            </form>
          </section>
          <section class="block">
            <h2>${t("calc.dispute")}</h2>
            <p>${t("calc.dispute.text")} ${outside("https://www.paypal.com/il/legalhub/paypal/buyer-protection", t("calc.dispute.terms"))}</p>
            <form class="fields" data-fields>
              <label>${t("calc.payon")}<input type="date" name="payOn" value="${draft.payOn}" /></label>
              <label>${t("calc.expected")}<input type="date" name="expectedOn" value="${draft.expectedOn}" /></label>
            </form>
            <div data-dispute aria-live="polite">${dispute()}</div>
          </section>
          <section class="block">
            <h2>${t("calc.rates")}</h2>
            <p class="fine" data-rate-note>${rateNote()}</p>
            <div class="fields" data-rates>${rateRows()}</div>
            <button type="button" data-refresh>${t("calc.rates.load")}</button>
          </section>
        </div>
        <aside class="block">
          <h2>${t("calc.estimate")}</h2>
          <div data-result aria-live="polite">${result()}</div>
          <div class="actions">
            <button type="button" class="primary" data-save-scenario>${t("calc.save")}</button>
            <button type="button" data-csv>${t("do.export")}</button>
            <button type="button" data-clear>${t("do.clear")}</button>
          </div>
          <div data-scenarios>${saved()}</div>
        </aside>
      </div>
    `;
  },
  mount(root) {
    const routes = current().get("view") === "routes";
    // Links from before listings had keys name a position in the list.
    const wanted = current().get("add");
    const added = wanted !== null && lineFromOffer(offers.find((o) => offerKey(o) === wanted) ?? offers[Number(wanted)]);
    if (added) {
      history.replaceState(null, "", link("calculator", current(), { add: "" }));
      draft.lines.push(added);
      kept(setDraft(draft));
      return rerender();
    }
    if (routes) return mountRoutes(root);
    if (current().get("view") === "budget") return;
    const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const update = (withRows = false) => {
      kept(setDraft(draft));
      if (withRows) {
        $("[data-lines]").innerHTML = String(lines());
        $("[data-options]").innerHTML = String(shippingRows());
        $("[data-rates]").innerHTML = String(rateRows());
        $("[data-rate-note]").innerHTML = String(rateNote());
      }
      $("[data-result]").innerHTML = String(result());
      $("[data-dispute]").innerHTML = String(dispute());
      for (const cell of root.querySelectorAll<HTMLElement>("[data-option-total]")) cell.textContent = optionTotal(Number(cell.dataset.optionTotal));
    };
    const addLine = (line: Line) => {
      draft.lines.push(line);
      update(true);
    };

    const edit = (price: Money, field: HTMLInputElement, number: number | null): Money =>
      field.name === "amount" ? { ...price, amount: number ?? 0 } : field.name === "currency" ? { ...price, currency: field.value } : price;
    const rateFields = () => {
      $("[data-rates]").innerHTML = String(rateRows());
    };

    root.addEventListener("input", (event) => {
      const field = event.target as HTMLInputElement;
      const number = field.value === "" ? null : Math.max(Number(field.value), 0);
      if (field.dataset.rate) {
        setOverride(field.dataset.rate, number);
        return update();
      }
      if (field.dataset.line) {
        const line = draft.lines[Number(field.dataset.line)]!;
        if (field.name === "label") line.label = field.value;
        if (field.name === "quantity") line.quantity = Math.max(Math.round(number ?? 1), 1);
        line.price = edit(line.price, field, number);
        if (field.name === "currency") rateFields();
        return update();
      }
      if (field.dataset.option) {
        const option = draft.shippingOptions[Number(field.dataset.option)]!;
        if (field.name === "name") option.name = field.value;
        option.price = edit(option.price, field, number);
        if (field.name === "currency") rateFields();
        return update();
      }
      switch (field.name) {
        case "shippingAmount":
        case "shippingCurrency": {
          const amount = $<HTMLInputElement>("[name=shippingAmount]").value;
          const currency = $<HTMLSelectElement>("[name=shippingCurrency]").value;
          draft.shipping = amount === "" ? null : { amount: Math.max(Number(amount), 0), currency };
          rateFields();
          break;
        }
        case "paymentFeePercent":
        case "conversionFeePercent":
        case "dutyPercent":
          draft[field.name] = number;
          break;
        case "carrier":
          kept(setCarrier(field.value));
          break;
        case "depositPercent":
          draft.depositPercent = number === null ? null : Math.min(number, 100);
          break;
        case "rateShiftPercent":
          draft.rateShiftPercent = number ?? 0;
          break;
        case "payOn":
        case "expectedOn":
          if (!field.value) return;
          draft[field.name] = field.value;
          break;
        default:
          return;
      }
      update();
    });

    root.addEventListener("change", (event) => {
      const field = event.target as HTMLSelectElement;
      if (!("addOffer" in field.dataset) || field.value === "") return;
      addLine(lineFromOffer(offers.find((o) => offerKey(o) === field.value))!);
      field.value = "";
    });

    root.addEventListener("click", async (event) => {
      const button = (event.target as Element).closest("button");
      if (!button) return;
      const data = button.dataset;
      if (data.remove) {
        draft.lines.splice(Number(data.remove), 1);
        update(true);
      } else if (data.drop) {
        draft.shippingOptions.splice(Number(data.drop), 1);
        update(true);
      } else if (data.use) {
        draft.shipping = { ...draft.shippingOptions[Number(data.use)]!.price };
        kept(setDraft(draft));
        rerender();
      } else if ("addOption" in data) {
        draft.shippingOptions.push({ name: t("calc.options.new", { n: formatNumber(draft.shippingOptions.length + 1) }), price: { amount: 0, currency: draft.shipping?.currency ?? "USD" } });
        update(true);
      } else if ("addBlank" in data) {
        addLine({ label: productById.get(mainProduct)!.code ?? "", quantity: 1, price: { amount: 0, currency: "USD" } });
      } else if ("clear" in data) {
        const before = draft;
        setDraft(blank());
        rerender();
        toast(t("calc.cleared"), { label: t("do.undo"), run: () => { setDraft(before); rerender(); } });
      } else if ("saveScenario" in data) {
        if (!draft.lines.length) return toast(t("calc.first"));
        const name = `${draft.lines.length === 1 ? draft.lines[0]!.label : tn("calc.items", draft.lines.length)}, ${new Date().toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}`;
        kept(save("scenarios", { ...scenarios(), [name]: draft }), "calc.saved");
        $("[data-scenarios]").innerHTML = String(saved() ?? "");
      } else if (data.open) {
        kept(setDraft(scenarios()[data.open]!));
        rerender();
      } else if (data.delete) {
        const rest = scenarios();
        delete rest[data.delete];
        save("scenarios", rest);
        $("[data-scenarios]").innerHTML = String(saved() ?? "");
      } else if ("csv" in data) {
        const cost = draft.lines.length ? orderCost(draft) : null;
        if (!draft.lines.length || !cost) return toast(t("calc.first.rate"));
        download("nt-estimate.csv", "text/csv", toCsv([
          [t("calc.item"), t("calc.quantity"), t("calc.unitprice"), t("calc.currency")],
          ...draft.lines.map((l) => [l.label, l.quantity, l.price.amount, l.price.currency]),
          [],
          [t("calc.part"), "ILS"],
          ...rowsOf(cost), [t(cost.complete ? "calc.total" : "calc.total.sofar"), cost.total],
          [t("calc.csv.missing"), partsText(cost) || t("calc.csv.nothing")],
        ]));
      } else if ("refresh" in data) {
        button.disabled = true;
        try {
          await refreshRates();
          update(true);
        } catch {
          toast(t("calc.rates.failed"));
        }
        button.disabled = false;
      }
    });
  },
};
