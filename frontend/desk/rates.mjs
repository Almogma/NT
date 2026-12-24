// Today's exchange rates for the next publish of the private page, which cannot fetch them itself:
// `node desk/rates.mjs rates.json && DESK_RATES=$PWD/rates.json npm run build:desk`
import { writeFileSync } from "node:fs";
const quotes = "USD,EUR,JPY,GBP,AUD,CAD,SGD,MYR,PHP,HKD,THB";
const answer = await fetch(`https://api.frankfurter.dev/v2/rates?base=ILS&quotes=${quotes}`);
if (!answer.ok) throw new Error(`The rate service answered ${answer.status}`);
const rows = (await answer.json()).filter((r) => r.rate > 0);
if (!rows.some((r) => r.quote === "USD")) throw new Error("No usable rates");
const ilsPer = Object.fromEntries([["ILS", 1], ...rows.map((r) => [r.quote, 1 / r.rate])]);
writeFileSync(process.argv[2], JSON.stringify({ ilsPer, date: rows.map((r) => r.date).sort().at(-1), source: "frankfurter.dev" }));
