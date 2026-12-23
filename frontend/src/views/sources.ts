import { monitoring, watch, type MonitoringSource, type Watch } from "../data";
import { formatStamp } from "../dates";
import { href, html, type Html } from "../html";
import { live } from "../live";
import { header, sourceLink, type View } from "../view";
import { liveSummary } from "./feed";

const GROUPS: [MonitoringSource["feasibility"], string, string][] = [
  ["ready", "Can be connected without permission", "Public pages or open developer keys."],
  ["permission", "Needs someone's permission", "The platform, or an admin of the server or channel, has to agree first."],
  ["paid", "Costs money", "The official API charges for use."],
  ["manual", "By hand only", "No permitted automatic access. You paste a link and the platform files it."],
];
const AI: Record<MonitoringSource["ai_allowed"], string> = {
  yes: "Allowed",
  no: "Not allowed, read by fixed rules",
  per_source: "Checked for each site",
  unchecked: "Terms still to be checked",
};

function item(m: MonitoringSource): Html {
  return html`<li>
    <h3>${m.name}</h3>
    <p>${m.method}</p>
    <dl class="facts">
      <div><dt>Limits</dt><dd>${m.limits}</dd></div>
      <div><dt>AI reading</dt><dd>${AI[m.ai_allowed]}</dd></div>
      <div><dt>Planned</dt><dd>Phase ${m.phase}</dd></div>
      ${m.needs_from_you && html`<div><dt>Needed from you</dt><dd>${m.needs_from_you}</dd></div>`}
    </dl>
    ${m.terms_url && html`<a class="source" href="${href(m.terms_url)}" target="_blank" rel="noopener noreferrer">Where this comes from</a>`}
  </li>`;
}

const every = (minutes: number) => (minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "hour" : `${minutes / 60} hours`);

function health(w: Watch): Html {
  const source = live.sources.find((s) => s.watch === w.id);
  if (!source) return html`<p class="health">Read every ${every(w.every_minutes)} when monitoring runs</p>`;
  if (source.health === "failing")
    return html`<p class="health health-failing">Not working: ${source.last_error}. ${source.failures} failed in a row${source.last_checked_at && html`, last read ${formatStamp(source.last_checked_at)}`}</p>`;
  if (source.health === "waiting") return html`<p class="health">Waiting for its first check</p>`;
  return html`<p class="health health-ok">Working, read ${formatStamp(source.last_checked_at!)}</p>`;
}

function watched(w: Watch): Html {
  return html`<li>
    <h3><a href="${href(w.url)}" target="_blank" rel="noopener noreferrer">${w.name}</a></h3>
    ${w.allowed && health(w)}
    <p>${w.terms_note}</p>
    ${sourceLink({ url: w.terms_url, checked_at: w.terms_checked_at }, "Terms")}
  </li>`;
}

export const sourcesView: View = {
  title: "Monitoring sources",
  render() {
    return html`
      ${header(
        "Monitoring sources",
        live.connected
          ? liveSummary()
          : html`This copy of the site does not monitor anything by itself. Monitoring runs on your own computer: <a href="https://github.com/Almogma/NT#run-the-monitoring" target="_blank" rel="noopener noreferrer">how to start it</a>.`,
      )}
      <section><h2>Pages that are monitored</h2><p>Each shop's terms were read before it was added.</p><ul class="monitoring">${watch.filter((w) => w.allowed).map(watched)}</ul></section>
      <section><h2>Shops whose terms rule it out</h2><p>Check these by hand.</p><ul class="monitoring">${watch.filter((w) => !w.allowed).map(watched)}</ul></section>
      ${GROUPS.map(([key, title, lead]) => {
        const list = monitoring.filter((m) => m.feasibility === key);
        return list.length > 0 && html`<section><h2>${title}</h2><p>${lead}</p><ul class="monitoring">${list.map(item)}</ul></section>`;
      })}
    `;
  },
};
