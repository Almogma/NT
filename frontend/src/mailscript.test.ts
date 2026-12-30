import { expect, test } from "vitest";
import manifest from "../../mail/appsscript.json";
import script from "../../mail/Code.gs?raw";
import { readMail } from "../telegram/mail";

/** Google's services, as far as the script uses them. */
function google(mails: { id: string; at: number; subject: string; answers?: string }[]) {
  const props = new Map([["ADDRESS", "https://bot.test/mail"]]);
  const sent: { id: string; from: string; subject: string }[] = [];
  const logged: string[] = [];
  const asked: { labelIds: string[]; q?: string }[] = [];
  const state = { answer: 200, triggers: [] as string[] };
  const services: Record<string, unknown> = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v), deleteProperty: (k: string) => props.delete(k) }) },
    ScriptApp: {
      getProjectTriggers: () => [...state.triggers],
      deleteTrigger: (t: string) => (state.triggers = state.triggers.filter((x) => x !== t)),
      newTrigger: (name: string) => ({ timeBased: () => ({ everyMinutes: (n: number) => ({ create: () => state.triggers.push(`${name}:${n}`) }) }) }),
    },
    Utilities: { getUuid: () => "0-1", DigestAlgorithm: { SHA_256: "" }, computeDigest: () => [-1, 1] },
    console: { log: (text: string) => logged.push(text), warn: () => undefined },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
    Gmail: { Users: {
      Labels: { list: () => ({ labels: [{ name: "INBOX", id: "INBOX" }, { name: "TCG", id: "L1" }] }) },
      Messages: {
        list: (_: string, how: { labelIds: string[] }) => (asked.push(how), mails.length ? { messages: mails.map(({ id }) => ({ id })) } : {}),
        get: (_: string, id: string, how: { format: string }) => {
          expect(how.format).toBe("metadata");
          const mail = mails.find((m) => m.id === id)!;
          return { internalDate: String(mail.at), payload: { headers: [{ name: "FROM", value: "Shop <a@shop.test>" }, { name: "Subject", value: mail.subject }, { name: "Reply-To", value: "b@shop.test" }, ...(mail.answers ? [{ name: "In-Reply-To", value: mail.answers }] : [])] } };
        },
      },
    } },
    UrlFetchApp: { fetch: (_: string, how: { payload: string }) => { if (state.answer === 200) sent.push(JSON.parse(how.payload)); return { getResponseCode: () => state.answer }; } },
  };
  const run = new Function(...Object.keys(services), `${script}; return { install, look, test };`) as (...given: unknown[]) => Record<"install" | "look" | "test", () => void>;
  return { sent, asked, state, logged, props, ...run(...Object.values(services)) };
}

test("the mail script tells of each new mail once, and again when the bot did not confirm", () => {
  const mails = [{ id: "old", at: Date.now() - 60_000, subject: "Old" }];
  const g = google(mails);
  g.install();
  g.install();
  expect(g.state.triggers).toEqual(["look:1"]);
  g.look();
  expect(g.sent).toEqual([]);
  mails.unshift({ id: "b", at: Date.now() + 2, subject: `Available: ${"x".repeat(900)}` }, { id: "a", at: Date.now() + 1, subject: "Back in stock" });
  g.state.answer = 500;
  expect(g.look).toThrow("500");
  g.state.answer = 200;
  g.look();
  g.look();
  expect(g.sent.map((s) => s.id)).toEqual(["a", "b"]);
  expect(g.sent[0]).toMatchObject({ from: "Shop <a@shop.test>", reply: "b@shop.test", subject: "Back in stock" });
  expect(g.sent[1]!.subject).toHaveLength(300);
  expect(g.asked.every((a) => a.labelIds[0] === "L1" && a.labelIds.length === 1 && !a.q)).toBe(true);
});

test("the bot takes the script's invented mail, and one that it can't read does not hold up the rest", () => {
  const g = google([]);
  g.install();
  g.test();
  expect(readMail(JSON.stringify(g.sent[0]))).toEqual({ ...g.sent[0], reply: "" });
  const odd = google([{ id: "x", at: Date.now() + 60_000, subject: "Naruto" }]);
  odd.install();
  odd.state.answer = 400;
  odd.look();
  odd.state.answer = 200;
  odd.look();
  expect(odd.sent).toEqual([]);
  odd.state.answer = 401;
  expect(odd.test).toThrow("fingerprint");
});

test("letters, codes and orders of a shop stay in the mailbox", () => {
  const subjects = {
    told: ["NT-01 is back in stock!", "Naruto pre-orders are live", "Your waitlisted item is available", "Le produit est de nouveau disponible", "🚀 Site-wide Restock 🚀", "Naruto pre-orders confirmed for Friday!", "NT-01 preview", "10% off Naruto with code NINJA", "Merry Christmas"],
    kept: ["Re: Naruto booster boxes in stock?", "RE: available for Israel", "Your sign-in code: 482910", "482910 is available as your code", "Order #1182 confirmed", "Your order is available", "Confirm your subscription",
      "You're on the list: Naruto Card Game - Enter: Naruto Uzumaki! (NT-01) Booster Box", "You are on the notification list for Naruto NT-01 Booster Box",
      "Bevestig je aanmelding voor Naruto Card Game", "Bestätigung für Produktinformation: Naruto Card Game", "Potvrďte přihlášení k upozornění na naskladnění produktu"],
  };
  const mails = [...subjects.told, ...subjects.kept].map((subject, n) => ({ id: `m${n}`, at: Date.now() + 60_000, subject }));
  const g = google([...mails, { id: "answer", at: Date.now() + 60_000, subject: "Naruto NT-01", answers: "<1@mail.test>" }]);
  g.install();
  g.look();
  expect(g.sent.map((s) => s.subject).toSorted()).toEqual(subjects.told.toSorted());
});

test("the script makes its key itself and logs only the fingerprint", () => {
  const g = google([]);
  g.install();
  const key = g.props.get("KEY")!;
  g.install();
  expect(g.props.get("KEY")).toBe(key);
  expect(new Set(g.logged)).toEqual(new Set(["Send this to the bot: /mail ff01"]));
});

test("the mail script may see headers only", () => {
  expect(manifest.oauthScopes.filter((s) => /gmail|mail\.google/.test(s))).toEqual(["https://www.googleapis.com/auth/gmail.metadata"]);
});
