import { logOf, purchases, totals } from "../../desk/calc";
import { formatDate, formatStamp } from "../dates";
import { html, type Html } from "../html";
import { formatNumber, pick, t, term, type Key } from "../i18n";
import { icon } from "../icons";
import { balance } from "../mine";
import { formatPrice } from "../money";
import { choosePassword, read, ready, Refused, signedIn, signIn, signOut, type KeptOrder } from "../orders";
import { MY_ORDERS } from "../privatepage";
import { empty, header, outside, rerender, waiting, type View } from "../view";

type Kept = Awaited<ReturnType<typeof read>>;
/** In memory only, so nothing of the orders outlives the page. */
let kept: Kept | null = null;
/** From the one-time link. It is taken off the address at once, so it does not stay in the browser's history. */
let code = "";
let readAt = 0;
const SHORTEST = 10;

const amount = (m: Parameters<typeof formatPrice>[0] | null): string => (m ? formatPrice(m) : t("orders.unknown"));
const fact = (name: Key, value: Html | string): Html => html`<div><dt>${t(name)}</dt><dd>${value}</dd></div>`;

function purchase(all: KeptOrder[]): Html {
  const first = all[0]!;
  const live = all.filter((o) => !o.cancelled);
  const same = <T,>(of: (o: KeptOrder) => T): T | null => (new Set(live.map(of)).size === 1 ? of(live[0]!) : null);
  const [stage, allocation, arrives, dispute, tracking] = [same((o) => o.stage), same((o) => o.allocation), same((o) => o.arrivesOn), same((o) => o.disputeBy), same((o) => o.tracking)];
  const sums = totals(all);
  const log = logOf(all);
  const firm = allocation === "physical" || allocation === "distributor_confirmed" || allocation === "retailer_confirmed";
  return html`<article class="card purchase"><div class="card-body">
    <div class="card-store"><h2><bdi>${first.supplierName}</bdi></h2>${live.length ? stage && html`<span class="tag strong">${t(`stage.${stage}`)}</span>` : html`<span class="tag">${t("orders.cancelled")}</span>`}</div>
    ${first.number && html`<p class="fine">${t("orders.number")}: <bdi>${first.number}</bdi></p>`}
    <ul class="goods">${all.map((o) => html`<li><span><bdi>${pick(o.title)}</bdi><small>${[
      `${o.quantity === null ? "" : `${formatNumber(o.quantity)} × `}${term("kind", o.unit)}`, o.release && t("orders.release", { on: formatDate(o.release) }), !stage && t(`stage.${o.stage}`), o.cancelled && live.length > 0 && t("orders.cancelled"),
    ].filter(Boolean).join(", ")}</small></span><b>${amount(balance(o).total === null ? null : { amount: balance(o).total!, currency: o.currency })}</b></li>`)}</ul>
    <dl class="facts tight">${fact("orders.goods", amount(sums.goods))}${fact("orders.shipping", amount(sums.shipping))}${fact("orders.total", html`<b>${amount(sums.total)}</b>`)}${fact("orders.paid", amount(sums.paid))}
      ${arrives && fact("orders.arrives", formatDate(arrives))}${tracking && fact("orders.tracking", html`<bdi>${tracking}</bdi>`)}${dispute && fact("orders.dispute", formatDate(dispute))}</dl>
    ${allocation && html`<p class="${firm ? "ok" : "warn"}">${t(`orders.allocation.${allocation}`)}</p>`}
    ${log.length > 0 && html`<details><summary>${t("orders.log")}</summary><ul class="log">${log.map((l) => html`<li><small class="fine">${formatDate(l.at)}</small><br /><span dir="auto">${l.text}</span></li>`)}</ul></details>`}
  </div></article>`;
}

const note = (): Html => html`<p class="fine">${t("orders.private")} ${outside(MY_ORDERS, t("crm.private.open"))}</p>`;
const page = ({ orders, updated }: Kept): Html => html`
  ${header(t("nav.orders"), t("orders.lead"), html`<button type="button" data-lock>${icon("lock")}${t("orders.close")}</button>`)}
  ${orders.length ? html`<div class="purchases">${purchases(orders).map((p) => purchase(p as KeptOrder[]))}</div>` : empty(t("orders.none"), undefined, "box")}
  ${note()}${updated && html`<p class="fine">${t("orders.updated", { when: formatStamp(updated) })}</p>`}`;

/** The hidden name lets a password manager keep the password under it. */
const box = (body: Html, submit: Key): Html => html`<form class="empty lock-box" data-key>${icon("lock")}${body}
  <input type="text" name="username" value="TCG MA" autocomplete="username" hidden readonly />
  <p class="warn" role="alert" hidden></p><button class="primary">${t(submit)}</button></form>`;
const field = (name: string, label: Key, kind: "current-password" | "new-password"): Html =>
  html`<label>${t(label)}<input type="password" name="${name}" autocomplete="${kind}" required maxlength="200" dir="ltr" /></label>`;

export const ordersView: View = {
  render(params) {
    if (params.has("setup")) {
      code = params.get("setup")!;
      history.replaceState(null, "", "#/orders");
    }
    if (code) return html`${header(t("orders.choose"), t("orders.choose.lead"))}${box(html`${field("password", "orders.new", "new-password")}${field("again", "orders.again", "new-password")}`, "orders.save")}`;
    if (signedIn()) return kept ? page(kept) : html`${header(t("nav.orders"), t("orders.lead"))}${waiting(t("app.loading"), 2)}`;
    return html`${header(t("nav.orders"), t("orders.locked"))}${box(field("password", "orders.password", "current-password"), "orders.open")}<p class="fine">${t("orders.forgot")}</p>${note()}`;
  },
  mount(root) {
    const form = root.querySelector<HTMLFormElement>("[data-key]");
    const alarm = root.querySelector<HTMLElement>("[data-key] [role=alert]");
    const say = (key: Key): void => {
      if (!alarm) return;
      alarm.textContent = t(key);
      alarm.hidden = false;
    };
    const trouble = (error: unknown): void => say(error instanceof Refused && error.why !== "session" ? `orders.error.${error.why}` : "orders.error.failed");

    root.querySelector("[data-lock]")?.addEventListener("click", () => {
      kept = null;
      void signOut();
      rerender();
    });

    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const [password, again] = [form.elements.namedItem("password") as HTMLInputElement, form.elements.namedItem("again") as HTMLInputElement | null];
      if (again && [...password.value].length < SHORTEST) return say("orders.error.short");
      if (again && again.value !== password.value) return say("orders.error.differ");
      const button = form.querySelector("button")!;
      const label = button.textContent!;
      button.disabled = true;
      button.textContent = t("orders.opening");
      alarm!.hidden = true;
      try {
        if (again) await choosePassword(code, password.value);
        else await signIn(password.value);
        code = "";
        // The focus leaves the field first: a page is not drawn again under someone who is typing.
        password.blur();
        rerender();
      } catch (error) {
        trouble(error);
        button.disabled = false;
        button.textContent = label;
        if (error instanceof Refused && error.why === "password") password.select();
        if (error instanceof Refused && error.why === "link") code = "";
      }
    });

    if (signedIn() && !code) {
      // Read again on every visit. What was read before stays on the page until then.
      const before = kept;
      if (before && Date.now() - readAt < 60_000) return;
      readAt = Date.now();
      read().then((now) => {
        kept = now;
        if (root.isConnected && JSON.stringify(now) !== JSON.stringify(before)) rerender();
      }, (error: unknown) => {
        readAt = 0;
        if (!(error instanceof Refused) || error.why !== "session") {
          if (!before && root.isConnected) root.querySelector(".waiting")?.replaceWith(document.createRange().createContextualFragment(String(html`${empty(t("orders.error.failed"), undefined, "lock")}${note()}`)));
          return;
        }
        kept = null;
        if (root.isConnected) rerender();
      });
    } else if (form && !code) {
      ready().then((yes) => {
        if (yes || !form.isConnected) return;
        for (const part of form.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) part.disabled = true;
        say("orders.notready");
      }, () => {}); // Whoever tries to open it is told then.
    }
  },
};
