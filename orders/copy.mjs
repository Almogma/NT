/**
 * Makes the copy of the orders that the site shows behind the password: node orders/copy.mjs <file>
 *
 * The file holds the private page's collection `orders`, one JSON document on each line, as Claude's artifact tools save it.
 * The answer, for the service's table `orders`, goes to standard output. Never save either of them in this repository.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const products = new Map(["data/products.json", ...readdirSync(new URL("games/", root)).map((game) => `games/${game}/data/products.json`)]
  .filter((path) => existsSync(new URL(path, root))).flatMap(read).map((p) => [p.id, p]));
const LANGUAGES = { en: ["English", "אנגלית"], ja: ["Japanese", "יפנית"] };
/** What the site shows. A contact, private reminders and what was known about the store stay on the private page. */
const SHOWN = [
  "supplier", "supplierName", "number", "product", "unit", "quantity", "allocated", "unitPrice", "currency", "deposit", "paid", "refunded", "payments",
  "carrier", "tracking", "arrivesOn", "stage", "log", "allocation", "shipping", "shippingPaid", "disputeBy", "cancelled",
];

const rows = readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((row) => row.data).map(({ id, data }) => {
  const p = products.get(data.product);
  const name = (n) => (p ? `${p.code ? `${p.code} ` : ""}${p.name}, ${LANGUAGES[p.language]?.[n] ?? p.language}` : data.product);
  return { id, ...Object.fromEntries(SHOWN.map((key) => [key, data[key] ?? null])), title: { en: name(0), he: name(1) }, release: p?.release_date ?? null };
});
console.log(JSON.stringify(rows));
