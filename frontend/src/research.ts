/** What the agents last published. It loads after the page is drawn, and pages that use it are drawn again. */
import { fetchChanges, fetchOpportunities, fetchReportIndex, fetchRuns, type Changes, type Opportunities, type ReportIndex, type Runs } from "./agent";

export const research = {
  /** False until the first answer, so "nothing yet" is never shown while still loading. */
  loaded: false,
  /** The published files could not be read. What was read before stays. */
  failed: false,
  opportunities: null as Opportunities | null,
  runs: null as Runs | null,
  changes: null as Changes | null,
  reports: null as ReportIndex | null,
};

/** True when there is something new to show. */
export async function refresh(): Promise<boolean> {
  const before = JSON.stringify(research);
  const answers = await Promise.allSettled([fetchOpportunities(), fetchRuns(), fetchChanges(), fetchReportIndex()]);
  const [opportunities, runs, changes, reports] = answers.map((a) => (a.status === "fulfilled" ? a.value : undefined));
  if (opportunities !== undefined) research.opportunities = opportunities as Opportunities | null;
  if (runs !== undefined) research.runs = runs as Runs | null;
  if (changes !== undefined) research.changes = changes as Changes | null;
  if (reports !== undefined) research.reports = reports as ReportIndex | null;
  research.failed = answers.some((a) => a.status === "rejected");
  research.loaded = true;
  return JSON.stringify(research) !== before;
}
