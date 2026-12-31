/** What the agents last published. It loads after the page is drawn, and pages that use it are drawn again. */
import { fetchChanges, fetchOpportunities, fetchReportIndex, fetchRuns, type Changes, type Opportunities, type ReportIndex, type Runs } from "./agent";
import { fetchIntel, withoutBlocked, type Intel } from "./intel";
import { blocked } from "./store";
import { fetchMarket, type MarketFile } from "./marketfile";
import { fetchOpenings, type Openings } from "./openings";
import { fetchSites, type Sites } from "./sites";
import { fetchTrust, type Trust } from "./trust";

export const research = {
  /** False until the first answer, so "nothing yet" is never shown while still loading. */
  loaded: false,
  /** The published files could not be read. What was read before stays. */
  failed: false,
  opportunities: null as Opportunities | null,
  runs: null as Runs | null,
  changes: null as Changes | null,
  reports: null as ReportIndex | null,
  trust: null as Trust | null,
  sites: null as Sites | null,
  market: null as MarketFile | null,
  openings: null as Openings | null,
  intel: null as Intel | null,
};

/** Without what comes from a store the user blocked. */
const shown = <T extends { items: { supplier: string | null }[] }>(file: T | null): T | null =>
  file && { ...file, items: file.items.filter((i) => i.supplier === null || !blocked.has(i.supplier)) };

/** True when there is something new to show. */
export async function refresh(): Promise<boolean> {
  const before = JSON.stringify(research);
  const answers = await Promise.allSettled([fetchOpportunities(), fetchRuns(), fetchChanges(), fetchReportIndex(), fetchTrust(), fetchSites(), fetchMarket(), fetchOpenings(), fetchIntel()]);
  const [opportunities, runs, changes, reports, trust, sites, market, openings, intel] = answers.map((a) => (a.status === "fulfilled" ? a.value : undefined));
  if (opportunities !== undefined) research.opportunities = shown(opportunities as Opportunities | null);
  if (runs !== undefined) research.runs = runs as Runs | null;
  if (changes !== undefined) research.changes = shown(changes as Changes | null);
  if (reports !== undefined) research.reports = reports as ReportIndex | null;
  if (trust !== undefined) research.trust = trust as Trust | null;
  if (sites !== undefined) research.sites = sites as Sites | null;
  if (openings !== undefined) research.openings = openings as Openings | null;
  if (intel !== undefined) research.intel = intel && withoutBlocked(intel as Intel, blocked);
  if (market !== undefined) {
    const file = market as MarketFile | null;
    research.market = file && { ...file, moves: file.moves.filter((m) => !blocked.has(m.supplier)), openings: file.openings.filter((o) => !blocked.has(o.supplier)) };
  }
  research.failed = answers.some((a) => a.status === "rejected");
  research.loaded = true;
  return JSON.stringify(research) !== before;
}
