/** The words that the data has for an answer about shipping. Every other one means that nobody knows yet. */
const YES = new Set(["confirmed", "yes", "verified", "policy", "supported"]);
const NO = new Set(["no", "forwarder", "unsupported", "restricted"]);
export const ships = (answer: string | null | undefined): boolean | null => (YES.has(answer ?? "") ? true : NO.has(answer ?? "") ? false : null);
