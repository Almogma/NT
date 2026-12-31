-- Were the grades right? What happened in the 14 days after each offer was first given a grade while it could be ordered.
-- Only what was known then decides the row, and only what came later decides the outcome. See HISTORY.md for how to read it.
WITH calls AS (
  SELECT game, offer, supplier, grade, min(at) at FROM ranks
  WHERE state IN ('preorder', 'in_stock') AND stage = 'active' AND grade IS NOT NULL AND price_minor > 0
  GROUP BY game, offer, supplier, grade
), judged AS (
  SELECT c.*, (SELECT r.price_minor FROM ranks r WHERE r.offer = c.offer AND r.at = c.at) price,
    (SELECT r.currency FROM ranks r WHERE r.offer = c.offer AND r.at = c.at) currency,
    strftime('%Y-%m-%dT%H:%M:%SZ', c.at, '+14 days') until
  FROM calls c
  WHERE c.at <= strftime('%Y-%m-%dT%H:%M:%SZ', (SELECT max(at) FROM passes), '-14 days')
    AND EXISTS (SELECT 1 FROM readings r WHERE r.offer = c.offer) -- a page that no program reads tells nothing
), seen AS (
  SELECT j.*, EXISTS (SELECT 1 FROM readings r WHERE r.offer = j.offer AND r.at > j.at AND r.at <= j.until AND r.state = 'sold_out' AND r.withdrawn IS NULL) sold_out,
    (SELECT r.price_minor FROM readings r WHERE r.offer = j.offer AND r.at > j.at AND r.at <= j.until AND r.currency = j.currency AND r.price_minor > 0 AND r.withdrawn IS NULL ORDER BY r.at DESC LIMIT 1) later
  FROM judged j
)
SELECT game, grade, count(*) offers, count(DISTINCT supplier) shops,
  round(100.0 * sum(sold_out) / count(*)) sold_out_percent,
  round(100.0 * sum(coalesce(later > price, 0)) / count(*)) dearer_percent,
  round(100.0 * sum(coalesce(later < price, 0)) / count(*)) cheaper_percent,
  CASE WHEN count(*) < 30 OR count(DISTINCT supplier) < 10 THEN 'too few to judge' ELSE 'enough to compare' END verdict
FROM seen GROUP BY game, grade ORDER BY game, offers DESC;
