import settingsFile from "../../data/agent.json";
import freshnessSample from "./samples/freshness.json";
import weeklySample from "./samples/weekly.json";
import changesSample from "./samples/changes.json";
import opportunitiesSample from "./samples/opportunities.json";
import indexSample from "./samples/report_index.json";
import reportSample from "./samples/report.json";
import runsSample from "./samples/runs.json";
import { describe, expect, it } from "vitest";
import {
  AGENTS,
  CHANGE_FIELDS,
  FLAGS,
  FRESHNESS,
  IMPORTANCES,
  STAGES,
  TOPICS,
  WORKERS,
  CAP_GATES,
  FACTORS,
  REPORT_SECTIONS,
  TIERS,
  VERIFY_GATES,
  agentHealth,
  fetchReport,
  fetchWeekly,
  reasons,
  settingsProblems,
  settingsText,
  total,
  type AgentInfo,
  type AgentRun,
  type AgentSettings,
  type Changes,
  type Freshness,
  type Opportunities,
  type Report,
  type ReportIndex,
  type Runs,
  type Weekly,
} from "./agent";

// The samples are checked against the backend's own models in backend/tests/test_daily.py.
const { items } = opportunitiesSample as Opportunities;
const settings = settingsFile as AgentSettings;

describe("opportunities", () => {
  it("uses only ids this page knows", () => {
    const gates: string[] = [...VERIFY_GATES, ...CAP_GATES];
    expect(items.flatMap((i) => i.gates).filter((g) => !gates.includes(g))).toEqual([]);
    expect(items.filter((i) => !STAGES.includes(i.stage) || i.flags.some((f) => !FLAGS.includes(f)))).toEqual([]);
    expect(items.filter((i) => !TIERS.includes(i.tier))).toEqual([]);
    expect(items.map((i) => i.factors.map((f) => f.id))).toEqual(items.map(() => [...FACTORS]));
  });

  it("adds up to what the backend worked out", () => {
    for (const item of items) {
      const weights = Object.fromEntries(item.factors.map((f) => [f.id, f.weight])) as AgentSettings["weights"];
      expect({ id: item.id, ...total(item.factors, weights) }).toEqual({
        id: item.id,
        score: item.score,
        coverage: item.coverage,
      });
    }
  });

  it("follows other weights, and leaves out what is not known", () => {
    const none = Object.fromEntries(FACTORS.map((id) => [id, 0])) as AgentSettings["weights"];
    const factors = [
      { id: "premium", weight: 25, earned: null },
      { id: "israel", weight: 7, earned: 7 },
      { id: "sealed_case", weight: 8, earned: 0 },
    ] as const;
    expect(total([...factors], { ...none, premium: 50, israel: 30, sealed_case: 20 })).toEqual({ score: 60, coverage: 50 });
    expect(total([...factors], none)).toEqual({ score: 0, coverage: 0 });
    expect(reasons({ factors: [...factors] })).toEqual(["israel"]);
  });
});

it("knows every agent, report section and changed field of the samples", () => {
  expect((runsSample as Runs).agents.map((a) => a.id)).toEqual([...AGENTS]);
  expect(Object.keys((reportSample as Report).sections)).toEqual([...REPORT_SECTIONS]);
  expect(Object.keys((indexSample as ReportIndex).reports[0]!.counts)).toEqual([...REPORT_SECTIONS]);
  const changes = (changesSample as Changes).items;
  expect(changes.length).toBeGreaterThan(0);
  expect(changes.filter((c) => !CHANGE_FIELDS.includes(c.field) || !IMPORTANCES.includes(c.importance))).toEqual([]);
  const workers = (runsSample as Runs).runs.flatMap((r) => r.workers ?? []);
  expect(workers.length).toBeGreaterThan(0);
  expect(workers.filter((w) => !WORKERS.includes(w.id))).toEqual([]);
  const fresh = freshnessSample as Freshness;
  expect(fresh.records.filter((r) => !TOPICS.includes(r.topic) || !FRESHNESS.includes(r.status))).toEqual([]);
  expect(Object.keys(fresh.today.topics)).toEqual([...TOPICS]);
  expect(Object.keys((weeklySample as unknown as Weekly).coverage)).toEqual([...TOPICS]);
});

it("judges an agent by the age and the end of its last run", () => {
  const agent = { id: "research", paused: false, every_minutes: null, daily_at: "06:30", next_run_at: null } as AgentInfo;
  const run = { agent: "research", started_at: "2026-12-24T04:30:00Z", status: "ok", trigger: "schedule" } as AgentRun;
  const after = (hours: number, last = run) => agentHealth(agent, [last], Date.parse(run.started_at) + hours * 3_600_000);
  expect([after(1), after(25), after(30), after(80)]).toEqual(["running", "running", "late", "stopped"]);
  expect(after(1, { ...run, status: "failed" })).toBe("failing");
  expect(agentHealth(agent, [])).toBe("never");
  const manual: AgentRun = { ...run, trigger: "manual" };
  expect(after(1, manual)).toBe("manual");
  expect(after(1, { ...manual, status: "failed" })).toBe("failing");
  // A run by hand does not hide that the schedule has stopped.
  expect(agentHealth(agent, [{ ...manual, started_at: "2026-12-28T04:30:00Z" }, run], Date.parse("2026-12-28T05:30:00Z"))).toBe("stopped");
  expect(agentHealth({ ...agent, paused: true }, [run])).toBe("paused");
});

it("asks only for reports that can exist", async () => {
  expect(await fetchReport("../state")).toBeNull();
  expect(await fetchWeekly("2026-W52/../../state")).toBeNull();
});

it("accepts the settings in use and names what is wrong with others", () => {
  expect(settingsProblems(settings)).toEqual([]);
  expect(JSON.parse(settingsText(settings))).toEqual(settingsFile);
  const wrong = structuredClone(settings);
  wrong.research.daily_at = "6:30";
  wrong.weights.market = 101;
  wrong.thresholds.good = 90;
  wrong.thresholds.hot = 80;
  wrong.keywords = [];
  expect(settingsProblems(wrong)).toEqual(["research.daily_at", "weights.market", "thresholds.good", "keywords"]);
});
