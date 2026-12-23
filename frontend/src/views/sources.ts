import { monitoring, type MonitoringSource } from "../data";
import { href, html, type Html } from "../html";
import { header, type View } from "../view";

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

export const sourcesView: View = {
  title: "Monitoring sources",
  render() {
    const connected = monitoring.filter((m) => m.state === "connected").length;
    return html`
      ${header("Monitoring sources", `${connected} of ${monitoring.length} sources are connected. Live monitoring needs the backend, which comes in phase 2. This page shows what each source allows.`)}
      ${GROUPS.map(([key, title, lead]) => {
        const list = monitoring.filter((m) => m.feasibility === key);
        return list.length > 0 && html`<section><h2>${title}</h2><p>${lead}</p><ul class="monitoring">${list.map(item)}</ul></section>`;
      })}
    `;
  },
};
