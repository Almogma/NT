import { offers, productById, products, supplierById, type Money } from "../data";
import { events } from "../data";
import { formatDate, today } from "../dates";
import { html, type Html } from "../html";
import { kindName } from "../labels";
import { disputeWindow, landedCost, type Line, type Scenario } from "../landed";
import { convert, CURRENCIES, formatMoney, overrides, rates, refreshRates, setOverride } from "../money";
import { load, save } from "../store";
import { download, header, options, toast, toCsv, type View } from "../view";

interface Draft extends Scenario {
  payOn: string;
  expectedOn: string;
}

const launch = events.find((e) => e.id === "launch-en")!.start;

const blank = (): Draft => ({
  lines: [],
  shipping: null,
  paymentFeePercent: null,
  conversionFeePercent: null,
  dutyPercent: null,
  vatPercent: 18,
  payOn: today(),
  expectedOn: launch,
});

let draft: Draft = { ...blank(), ...load<Partial<Draft>>("draft", {}) };
const scenarios = (): Record<string, Draft> => load("scenarios", {});

function lineFromOffer(index: number): Line | null {
  const offer = offers[index];
  if (!offer?.price) return null;
  const product = productById.get(offer.product)!;
  const label = `${product.code ?? product.name} ${kindName(offer.unit).toLowerCase()}, ${supplierById.get(offer.supplier)!.name}`;
  return { label, quantity: 1, price: offer.price };
}

const currencyOptions = (selected: string) => options(CURRENCIES.map((c): [string, string] => [c, c]), selected);

function result(): Html {
  if (!draft.lines.length) return html`<p class="empty">Add a product to see its cost.</p>`;
  const table = rates();
  const cost = landedCost(draft, table);
  if (!cost)
    return html`<p class="warn">A currency in your list has no exchange rate. Load rates or enter one below.</p>`;
  const usd = (ils: number) => convert({ amount: ils, currency: "ILS" }, "USD", table);
  const line = (label: string, value: number | null, strong = false) => {
    const dollars = value === null ? null : usd(value);
    return html`<tr class="${strong && "total"}">
      <th scope="row">${label}</th>
      <td class="num">${value === null ? "Not known" : formatMoney(value, "ILS")}</td>
      <td class="num">${dollars === null ? "" : formatMoney(dollars, "USD")}</td>
    </tr>`;
  };
  const byCurrency = Object.entries(Object.groupBy(draft.lines, (l) => l.price.currency)).map(([currency, group]) =>
    formatMoney(group!.reduce((sum, l) => sum + l.price.amount * l.quantity, 0), currency),
  );
  return html`
    <table class="result">
      <thead><tr><th><span class="sr">Part</span></th><th class="num">ILS</th><th class="num">USD</th></tr></thead>
      <tbody>
        ${line("Goods", cost.goods)} ${line("Shipping", cost.shipping)} ${line("Payment and conversion fees", cost.fees)}
        ${line("Customs duty", cost.duty)} ${line("Import VAT", cost.vat)}
        ${line(cost.missing.length ? "Total so far" : "Estimated total", cost.total, true)}
      </tbody>
    </table>
    <p class="fine">Goods in original currency: ${byCurrency.join(" + ")}.</p>
    ${cost.missing.length > 0 && html`<p class="warn">Not included: ${cost.missing.join(", ")}. Fill them in for a full estimate, or enter 0 if there is none.</p>`}
  `;
}

function dispute(): Html {
  const { endsOn, spareDays } = disputeWindow(draft.payOn, draft.expectedOn);
  return spareDays < 0
    ? html`<p class="warn">The window closes on ${formatDate(endsOn)}, ${-spareDays} days before you expect the goods. You could not open an "item not received" dispute by then.</p>`
    : html`<p class="ok">The window stays open until ${formatDate(endsOn)}, ${spareDays} days after you expect the goods.</p>`;
}

const percent = (name: keyof Draft, label: string, hint: string) =>
  html`<label>${label}<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.1" name="${name}" value="${draft[name] as number | null}" placeholder="Not known" />%</span><small>${hint}</small></label>`;

function lines(): Html {
  return html`${draft.lines.map(
    (l, i) => html`<li>
      <label>Item<input name="label" data-line="${i}" value="${l.label}" /></label>
      <label>Quantity<input type="number" inputmode="numeric" min="1" step="1" name="quantity" data-line="${i}" value="${l.quantity}" /></label>
      <label>Unit price<input type="number" inputmode="decimal" min="0" step="0.01" name="amount" data-line="${i}" value="${l.price.amount}" /></label>
      <label>Currency<select name="currency" data-line="${i}">${currencyOptions(l.price.currency)}</select></label>
      <button type="button" data-remove="${i}" aria-label="Remove ${l.label}">Remove</button>
    </li>`,
  )}`;
}

function rateRows(): Html {
  const table = rates();
  const used = new Set(["USD", ...draft.lines.map((l) => l.price.currency), draft.shipping?.currency ?? "USD"]);
  used.delete("ILS");
  return html`${[...used].map(
    (c) => html`<label>1 ${c} in shekels<input type="number" inputmode="decimal" min="0" step="any" data-rate="${c}" value="${overrides[c]}" placeholder="${table?.ilsPer[c]?.toFixed(4) ?? "No rate"}" /></label>`,
  )}`;
}

function rateNote(): Html {
  const table = rates();
  return table?.date
    ? html`Rates from ${table.source}, dated ${table.date}. Type a number to use your own.`
    : html`No rates loaded. Load them or type your own.`;
}

export const calculatorView: View = {
  title: "Calculator",
  render() {
    const listed = offers.map((o, i) => ({ o, i })).filter(({ o }) => o.price);
    return html`
      ${header("Purchase calculator", "Estimate what an order costs once it reaches Israel. Anything you leave empty is reported as missing, never counted as zero.")}
      <div class="calculator">
        <div>
          <section>
            <h2>Items</h2>
            <ul class="lines" data-lines>${lines()}</ul>
            <div class="add">
              <label>Add a listing<select data-add-offer>${options([["", "Choose a listing"], ...listed.map(({ o, i }): [string, string] => [String(i), `${lineFromOffer(i)!.label}, ${formatMoney(o.price!.amount, o.price!.currency)}`])], "")}</select></label>
              <button type="button" data-add-blank>Add my own item</button>
            </div>
          </section>
          <section>
            <h2>Shipping, fees and tax</h2>
            <form class="fields" data-fields>
              <label>Shipping<span class="unit"><input type="number" inputmode="decimal" min="0" step="0.01" name="shippingAmount" value="${draft.shipping?.amount}" placeholder="Not known" /><select name="shippingCurrency" aria-label="Shipping currency">${currencyOptions(draft.shipping?.currency ?? "USD")}</select></span><small>Include any forwarding warehouse.</small></label>
              ${percent("paymentFeePercent", "Payment fee", "Charged by the seller or service.")}
              ${percent("conversionFeePercent", "Currency conversion fee", "Charged by PayPal or your card.")}
              ${percent("dutyPercent", "Customs duty", "Ask a customs broker for the class of trading cards.")}
              ${percent("vatPercent", "Import VAT", "18% is the Israeli rate. Goods for resale count as a commercial import.")}
            </form>
          </section>
          <section>
            <h2>PayPal dispute window</h2>
            <p>An "item not received" dispute must be opened within 180 days of paying. PayPal also excludes items bought for resale. <a href="https://www.paypal.com/il/legalhub/paypal/buyer-protection" target="_blank" rel="noopener noreferrer">PayPal's terms for Israel</a></p>
            <form class="fields" data-fields>
              <label>You pay on<input type="date" name="payOn" value="${draft.payOn}" /></label>
              <label>You expect the goods on<input type="date" name="expectedOn" value="${draft.expectedOn}" /></label>
            </form>
            <div data-dispute aria-live="polite">${dispute()}</div>
          </section>
          <section>
            <h2>Exchange rates</h2>
            <p class="fine" data-rate-note>${rateNote()}</p>
            <div class="fields" data-rates>${rateRows()}</div>
            <button type="button" data-refresh>Load latest rates</button>
          </section>
        </div>
        <aside>
          <h2>Estimate</h2>
          <div data-result aria-live="polite">${result()}</div>
          <div class="actions">
            <button type="button" data-save-scenario>Save scenario</button>
            <button type="button" data-csv>Export CSV</button>
            <button type="button" data-clear>Clear</button>
          </div>
          <div data-scenarios>${saved()}</div>
        </aside>
      </div>
    `;
  },
  mount(root) {
    const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const update = (withLines = false) => {
      if (!save("draft", draft)) toast("This browser is blocking storage, so your work will not be kept.");
      if (withLines) $("[data-lines]").innerHTML = String(lines());
      $("[data-result]").innerHTML = String(result());
      $("[data-dispute]").innerHTML = String(dispute());
    };
    const updateRates = () => {
      $("[data-rates]").innerHTML = String(rateRows());
      $("[data-rate-note]").innerHTML = String(rateNote());
    };
    const addLine = (line: Line) => {
      draft.lines.push(line);
      update(true);
      updateRates();
    };

    const params = new URLSearchParams(location.hash.split("?")[1]);
    const added = params.has("add") && lineFromOffer(Number(params.get("add")));
    if (added) {
      history.replaceState(null, "", "#/calculator");
      addLine(added);
    }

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
        if (field.name === "amount") line.price = { ...line.price, amount: number ?? 0 };
        if (field.name === "currency") {
          line.price = { ...line.price, currency: field.value };
          updateRates();
        }
        return update();
      }
      switch (field.name) {
        case "shippingAmount":
        case "shippingCurrency": {
          const amount = $<HTMLInputElement>("[name=shippingAmount]").value;
          const currency = $<HTMLSelectElement>("[name=shippingCurrency]").value;
          draft.shipping = amount === "" ? null : ({ amount: Math.max(Number(amount), 0), currency } satisfies Money);
          updateRates();
          break;
        }
        case "paymentFeePercent":
        case "conversionFeePercent":
        case "dutyPercent":
        case "vatPercent":
          draft[field.name] = number;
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
      addLine(lineFromOffer(Number(field.value))!);
      field.value = "";
    });

    root.addEventListener("click", async (event) => {
      const button = (event.target as Element).closest("button");
      if (!button) return;
      const data = button.dataset;
      if (data.remove) {
        draft.lines.splice(Number(data.remove), 1);
        update(true);
      } else if ("addBlank" in data) {
        addLine({ label: products[0]!.code!, quantity: 1, price: { amount: 0, currency: "USD" } });
      } else if ("clear" in data) {
        const before = draft;
        draft = blank();
        save("draft", draft);
        rerender();
        toast("Calculator cleared.", { label: "Undo", run: () => { draft = before; save("draft", draft); rerender(); } });
      } else if ("saveScenario" in data) {
        if (!draft.lines.length) return toast("Add an item first.");
        const name = `${draft.lines.length === 1 ? draft.lines[0]!.label : `${draft.lines.length} items`}, ${new Date().toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}`;
        toast(save("scenarios", { ...scenarios(), [name]: draft }) ? "Scenario saved in this browser." : "This browser is blocking storage.");
        $("[data-scenarios]").innerHTML = String(saved());
      } else if (data.open) {
        draft = structuredClone(scenarios()[data.open]!);
        save("draft", draft);
        rerender();
      } else if (data.delete) {
        const rest = scenarios();
        delete rest[data.delete];
        save("scenarios", rest);
        $("[data-scenarios]").innerHTML = String(saved());
      } else if ("csv" in data) {
        const cost = landedCost(draft, rates());
        if (!draft.lines.length || !cost) return toast("Add an item and its exchange rate first.");
        const rows = [
          ["Item", "Quantity", "Unit price", "Currency"],
          ...draft.lines.map((l) => [l.label, l.quantity, l.price.amount, l.price.currency]),
          [],
          ["Part", "ILS"],
          ["Goods", cost.goods], ["Shipping", cost.shipping], ["Fees", cost.fees], ["Customs duty", cost.duty], ["Import VAT", cost.vat], ["Total", cost.total],
          ["Not included", cost.missing.join(", ") || "Nothing"],
        ];
        download("nt-estimate.csv", "text/csv", toCsv(rows));
      } else if ("refresh" in data) {
        button.disabled = true;
        try {
          await refreshRates();
          updateRates();
          update();
        } catch {
          toast("Could not load exchange rates. Type your own, or try again later.");
        }
        button.disabled = false;
      }
    });
  },
};

const rerender = () => window.dispatchEvent(new HashChangeEvent("hashchange"));

function saved(): Html | null {
  const entries = Object.entries(scenarios());
  if (!entries.length) return null;
  const table = rates();
  return html`<h2>Saved scenarios</h2>
    <ul class="scenarios">
      ${entries.map(([name, s]) => {
        const cost = landedCost(s, table);
        return html`<li>
          <div><b>${name}</b><span>${cost ? formatMoney(cost.total, "ILS") : "No rate"}${cost && cost.missing.length > 0 && ` without ${cost.missing.join(", ")}`}</span></div>
          <button type="button" data-open="${name}">Open</button>
          <button type="button" data-delete="${name}" aria-label="Delete ${name}">Delete</button>
        </li>`;
      })}
    </ul>`;
}
