/** Questions in plain words, answered from the records alone. */
import { answer, QUESTIONS, type Answer, type Fact } from "../answers";
import { storeCard } from "./storecard";
import { formatStamp } from "../dates";
import { html, type Html } from "../html";
import { t, type Key } from "../i18n";
import { icon } from "../icons";
import { openPalette } from "../palette";
import { header, outside, type View } from "../view";

const FULL: Partial<Record<Answer["question"], { text: Key; hash: string }>> = {
  cheapest: { text: "nav.hunter", hash: "#/hunter" }, landed: { text: "nav.calculator", hash: "#/calculator" }, paypal: { text: "nav.suppliers", hash: "#/suppliers?pay=paypal" }, distributors: { text: "nav.suppliers", hash: "#/suppliers?only=wholesale" },
  allocation: { text: "nav.hunter", hash: "#/hunter" }, closing: { text: "nav.calendar", hash: "#/calendar?view=list" }, new: { text: "nav.changes", hash: "#/changes?topic=new&since=today" }, changed: { text: "nav.changes", hash: "#/changes?since=1" },
  budget: { text: "budget.tab", hash: "#/calculator?view=budget" }, system: { text: "nav.agents", hash: "#/agents?tab=health" }, risks: { text: "review.title", hash: "#/agents?tab=review" },
  committed: { text: "nav.crm", hash: "#/crm" }, unanswered: { text: "nav.crm", hash: "#/crm" }, hot: { text: "nav.opportunities", hash: "#/opportunities" }, israel: { text: "nav.suppliers", hash: "#/suppliers?israel=1" }, release: { text: "nav.calendar", hash: "#/calendar" },
};
const row = (f: Fact): Html => html`<li>
  <div><b>${f.hash ? html`<a href="${f.hash}"><bdi>${f.title}</bdi></a>` : f.title}</b>${f.detail && html`<small class="muted block">${f.detail}</small>`}</div>
  <p dir="auto">${f.value}</p>
  <small class="muted">${f.url ? outside(f.url, new URL(f.url).hostname.replace(/^www\./, "")) : f.at && t("ask.yours", { when: formatStamp(f.at) })}${f.url && f.at && html` ${formatStamp(f.at)}`}</small></li>`;

function reply(asked: string): Html {
  const found = answer(asked);
  if (!found) return html`<article class="card answer"><p class="answer-say">${t("ask.unknown")}</p><p><button type="button" data-search>${icon("search")}${t("ask.unknown.search")}</button></p></article>`;
  if ("store" in found) return html`<p class="answer-say">${t("ask.store", { name: found.store.name })}</p><ul class="suppliers">${storeCard(found.store)}</ul>`;
  const full = FULL[found.question];
  return html`<article class="card answer">
    ${found.about.length > 0 && html`<p class="tags"><span class="muted">${t("ask.about")}</span>${found.about.map((x) => html`<span class="tag">${x}</span>`)}</p>`}
    <p class="answer-say">${found.say}</p>
    ${found.gap && html`<p class="answer-gap">${icon("question")}<span><b>${t("ask.gap")}</b> ${found.gap}</span></p>`}
    ${found.facts.length > 0 && html`<h2>${t("ask.sources")}</h2><ul class="facts-list">${found.facts.map(row)}</ul>`}
    ${full && html`<p><a class="button" href="${full.hash}">${t(full.text)}</a></p>`}
  </article>`;
}

export const askView: View = {
  render(params) {
    const asked = (params.get("q") ?? "").trim().slice(0, 300);
    const examples = QUESTIONS.toReversed().map((q) => t(`ask.q.${q}`));
    return html`${header(t("nav.ask"), t("ask.lead"))}
      <form class="ask" data-ask role="search"><label class="sr" for="ask">${t("ask.label")}</label><input id="ask" name="q" type="text" dir="auto" maxlength="300" autocomplete="off" value="${asked}" placeholder="${t("ask.q.cheapest")}" /><button class="primary">${t("ask.go")}</button></form>
      <div role="status">${asked && reply(asked)}</div>
      <section class="ask-try"><h2>${t("ask.try")}</h2><p class="chips">${examples.map((x) => html`<a class="button small" href="#/ask?q=${encodeURIComponent(x)}" ${x === asked && "aria-current=true"}>${x}</a>`)}</p></section>`;
  },
  mount(root) {
    root.querySelector<HTMLFormElement>("[data-ask]")!.addEventListener("submit", (e) => {
      e.preventDefault();
      const asked = root.querySelector<HTMLInputElement>("#ask")!.value.trim();
      location.hash = asked ? `#/ask?q=${encodeURIComponent(asked)}` : "#/ask";
    });
    root.querySelector("[data-search]")?.addEventListener("click", openPalette);
  },
};
