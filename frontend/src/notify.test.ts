import { expect, it } from "vitest";
import type { FeedItem } from "./live";
import { fits } from "./notify";
import { newRule, type Rule } from "./rules";

const item = (values: Partial<FeedItem>): FeedItem => ({
  id: "a", kind: "price_down", title: { en: "", he: "" }, summary: null, url: "https://example.com", language: "en",
  status: "unverified", priority: 2, discovered_at: "2026-12-23T12:00:00Z", product: "nt-01-en", supplier: "turol",
  unit: "booster_box", country: "ES", price: null, premium: null, previous_premium: null, wholesale: false, ...values,
});

// The same cases as test_rules_about_the_official_price in backend/tests/test_alerts.py.
it.each<[Partial<Rule>, Partial<FeedItem>, boolean]>([
  [{ max_premium: 25 }, { premium: 24.9 }, true],
  [{ max_premium: 25 }, { premium: 25 }, false],
  [{ max_premium: 0 }, { premium: 0.4 }, true],
  [{ max_premium: -0.5 }, { premium: 0 }, false],
  [{ max_premium: 25 }, {}, false],
  [{ min_premium_drop: 10 }, { premium: 20, previous_premium: 31 }, true],
  [{ min_premium_drop: 10 }, { premium: 20, previous_premium: 29 }, false],
  [{ min_premium_drop: 10 }, { premium: 20 }, false],
  [{ wholesale: true, max_premium: -0.5 }, { premium: -30, wholesale: true }, true],
  [{ wholesale: true }, {}, false],
  [{ tiers: ["hot"] }, { tier: "hot" }, true],
  [{ tiers: ["hot"] }, { tier: "hot_forwarding" }, false],
  [{ tiers: ["hot"] }, {}, false],
  [{ min_credibility: 70, min_reviews: 20, min_rating: 4 }, { credibility: 70, reviews: 20, rating: 4 }, true],
  [{ min_credibility: 70 }, { credibility: 69 }, false],
  [{ min_quantity: 4 }, { quantity: null }, false],
  [{ ships_to_israel: true }, { ships_to_israel: "forwarder" }, false],
  [{ ships_to_israel: true, paypal: true }, { ships_to_israel: "confirmed", paypal: true }, true],
  [{ paypal: true }, { paypal: null }, false],
])("rule %o on %o gives %s", (rule, news, expected) => {
  expect(fits(item(news), newRule(rule))).toBe(expected);
});
