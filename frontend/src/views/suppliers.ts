import { offers, productById, supplierById, suppliers, type Supplier } from "../data";
import { href, html, type Html } from "../html";
import { countryName, flag, kindName, state, supplierStatus, supplierStatusName, yesNo } from "../labels";
import { formatPrice } from "../money";
import { bookmarks, load, save, toggleBookmark } from "../store";
import { download, header, options, sourceLink, toast, toCsv, type View } from "../view";

const STATUS_ORDER = ["verified_supplier", "trusted_candidate", "needs_verification", "high_risk", "blacklisted"];

function filterSuppliers(params: URLSearchParams): Supplier[] {
  const words = (params.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const country = params.get("country");
  const kind = params.get("kind");
  const only = params.get("only");
  return suppliers
    .filter((s) => {
      const text = `${s.name} ${countryName(s.country)} ${s.region ?? ""} ${s.claims.map((c) => c.text).join(" ")}`;
      return (
        words.every((w) => text.toLowerCase().includes(w)) &&
        (!country || s.country === country) &&
        (!kind || s.kind === kind) &&
        (only !== "naruto" || s.naruto_listed) &&
        (only !== "candidates" || !s.naruto_listed) &&
        (only !== "wholesale" || s.wholesale === true) &&
        (only !== "paypal" || s.accepts_paypal === true) &&
        (only !== "saved" || bookmarks.has(s.id))
      );
    })
    .toSorted((a, b) =>
      params.get("sort") === "country"
        ? countryName(a.country).localeCompare(countryName(b.country)) || a.name.localeCompare(b.name)
        : params.get("sort") === "name"
          ? a.name.localeCompare(b.name)
          : STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name),
    );
}

function contactLink(channel: string, value: string): Html {
  if (channel === "email") return html`<a href="mailto:${value}">${value}</a>`;
  return html`<span class="ltr">${value}</span>`;
}

function row(s: Supplier, open: boolean): Html {
  const listed = offers.filter((o) => o.supplier === s.id);
  const saved = bookmarks.has(s.id);
  return html`<li class="supplier">
    <details ${open && "open"} id="s-${s.id}">
      <summary>
        ${flag(s.country) ?? html`<span class="flag flag-none"></span>`}
        <span class="supplier-name">${s.name}<small>${kindName(s.kind)}, ${s.country ? countryName(s.country) : (s.region ?? "country not confirmed")}</small></span>
        <span class="supplier-naruto">${s.naruto_listed ? (s.kind === "distributor" ? "Distributes Naruto" : "Lists Naruto") : "Other Bandai games"}</span>
        ${supplierStatus(s.status)}
      </summary>
      <div class="supplier-body">
        <div>
          <h3>What we know</h3>
          <ul class="claims">
            ${s.claims.map((c) => html`<li>${c.text} ${sourceLink(c)}</li>`)}
          </ul>
          ${s.risks.length > 0 &&
          html`<h3>Risk indicators</h3>
            <ul class="claims risks">
              ${s.risks.map((r) => html`<li>${r.text} ${sourceLink(r)}</li>`)}
            </ul>`}
          ${listed.length > 0 &&
          html`<h3>Listings</h3>
            <ul class="claims">
              ${listed.map(
                (o) =>
                  html`<li>
                    ${productById.get(o.product)!.code ?? productById.get(o.product)!.name} ${kindName(o.unit).toLowerCase()},
                    ${o.price ? formatPrice(o.price) : "no price shown"} ${state(o.state)} ${sourceLink(o)}
                  </li>`,
              )}
            </ul>`}
        </div>
        <div>
          <dl class="facts">
            <div><dt>Ships to Israel</dt><dd>${yesNo(s.ships_to_israel)}</dd></div>
            <div><dt>Takes PayPal</dt><dd>${yesNo(s.accepts_paypal)}</dd></div>
            <div><dt>Sells wholesale</dt><dd>${yesNo(s.wholesale)}</dd></div>
            <div><dt>Bandai TCG+ store needed</dt><dd>${yesNo(s.requires_tcg_plus)}</dd></div>
            <div>
              <dt>Website</dt>
              <dd>${s.website ? html`<a href="${href(s.website)}" target="_blank" rel="noopener noreferrer">${new URL(s.website).hostname.replace(/^www\./, "")}</a>` : "None published"}</dd>
            </div>
            ${s.contacts.map((c) => html`<div><dt>${c.channel === "whatsapp" ? "WhatsApp" : c.channel === "email" ? "Email" : "Phone"}</dt><dd>${contactLink(c.channel, c.value)}</dd></div>`)}
          </dl>
          <label class="note-field">Your notes <textarea data-note="${s.id}" rows="3" placeholder="Saved in this browser only">${load<Record<string, string>>("notes", {})[s.id]}</textarea></label>
          <button type="button" data-save="${s.id}" aria-pressed="${String(saved)}">${saved ? "Saved" : "Save supplier"}</button>
        </div>
      </div>
    </details>
  </li>`;
}

export const suppliersView: View = {
  title: "Suppliers",
  render(params) {
    const shown = filterSuppliers(params);
    const countries = [...new Set(suppliers.map((s) => s.country).filter((c) => c !== null))].toSorted((a, b) =>
      countryName(a).localeCompare(countryName(b)),
    );
    const selected = (name: string) => params.get(name) ?? "";
    return html`
      ${header("Suppliers", html`Bandai's official distributors, shops that already list Naruto, and shops that sell other Bandai games and may get an allocation. Only the distributors are confirmed by Bandai.`)}
      <form class="filters" data-filters>
        <label class="grow">Search <input type="search" name="q" value="${selected("q")}" placeholder="Name, country or detail" /></label>
        <label>Country <select name="country">${options([["", "All"], ...countries.map((c): [string, string] => [c, countryName(c)])], selected("country"))}</select></label>
        <label>Type <select name="kind">${options([["", "All"], ...["distributor", "wholesaler", "retailer", "marketplace_seller"].map((k): [string, string] => [k, kindName(k)])], selected("kind"))}</select></label>
        <label>Show <select name="only">${options([["", "Everyone"], ["naruto", "Lists Naruto"], ["candidates", "May list it later"], ["wholesale", "Sells wholesale"], ["paypal", "Takes PayPal"], ["saved", "Saved by you"]], selected("only"))}</select></label>
        <label>Sort <select name="sort">${options([["", "Status"], ["country", "Country"], ["name", "Name"]], selected("sort"))}</select></label>
        <output>${shown.length} of ${suppliers.length}</output>
        <button type="button" data-export>Export CSV</button>
      </form>
      ${shown.length
        ? html`<ul class="suppliers">${shown.map((s) => row(s, s.id === params.get("id")))}</ul>`
        : html`<p class="empty">No supplier matches. Clear a filter to see more.</p>`}
    `;
  },
  mount(root) {
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const target = params.get("id");
    if (target && supplierById.has(target)) root.querySelector(`#s-${target}`)?.scrollIntoView({ block: "center" });

    root.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button");
      if (button?.dataset.save) {
        const stored = toggleBookmark(button.dataset.save);
        const saved = bookmarks.has(button.dataset.save);
        button.setAttribute("aria-pressed", String(saved));
        button.textContent = saved ? "Saved" : "Save supplier";
        if (!stored) toast("This browser is blocking storage, so the change will be lost when you leave.");
      }
      if (button && "export" in button.dataset) {
        const rows = filterSuppliers(params).map((s) => [
          s.name, countryName(s.country), kindName(s.kind), supplierStatusName[s.status], s.website,
          yesNo(s.ships_to_israel), yesNo(s.accepts_paypal), yesNo(s.wholesale),
          s.contacts.map((c) => `${c.channel}: ${c.value}`).join("; "),
          s.claims.map((c) => c.text).join(" | "), s.risks.map((r) => r.text).join(" | "),
          s.claims.map((c) => c.url).join(" "),
        ]);
        const head = ["Name", "Country", "Type", "Status", "Website", "Ships to Israel", "Takes PayPal", "Wholesale", "Contacts", "Known facts", "Risks", "Sources"];
        download("nt-suppliers.csv", "text/csv", toCsv([head, ...rows]));
      }
    });
    root.addEventListener("change", (event) => {
      const field = event.target as HTMLTextAreaElement;
      if (!field.dataset.note) return;
      const notes = load<Record<string, string>>("notes", {});
      toast(save("notes", { ...notes, [field.dataset.note]: field.value }) ? "Note saved" : "This browser is blocking storage.");
    });
  },
};
