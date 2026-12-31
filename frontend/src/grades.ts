/** The classes of an offer, the best first. INTELLIGENCE.md says what each one means. The bot reads this list too. */
export const GRADES = ["critical", "exceptional", "strong", "interesting", "standard", "insufficient_evidence", "high_risk"] as const;
export type Grade = (typeof GRADES)[number];
