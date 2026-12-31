/** How the market moved, as the monitoring last published it. Written by backend/ntintel/market.py. */
import { fetchFile, AGENT_DATA_URL } from "./agent";
import type { Language, OfferState } from "./data";

export const WINDOWS = ["day", "week", "month", "quarter"] as const;
export type Window = (typeof WINDOWS)[number];

/** The median change of the same listings, each in its own currency. See backend/ntintel/market.py. */
export interface Trend {
  /** "collecting": the readings do not reach back that far yet. "too_few": not enough listings were read twice. */
  status: "ready" | "collecting" | "too_few";
  compared: number;
  up: number;
  down: number;
  same: number;
  percent: number | null;
  /** The first day on which the window is full. */
  ready_on: string | null;
}
export interface MarketPart {
  /** Open offers, and those whose distance from the reference is known. Files of before leave the second out. */
  open: number;
  measured?: number;
  trends: Record<Window, Trend>;
}
export interface MarketGroup extends MarketPart {
  product: string;
  unit: string;
  language: Language;
}
export interface Move {
  offer: string;
  supplier: string;
  product: string;
  unit: string;
  currency: string;
  before_minor: number;
  after_minor: number;
  percent: number;
  before_at: string;
  at: string;
  url: string;
}
/** A listing that opened for orders, or closed. */
export interface Opening {
  offer: string;
  supplier: string;
  product: string;
  unit: string;
  before: OfferState;
  after: OfferState;
  at: string;
  url: string;
}
export interface MarketFile {
  version: 1;
  generated_at: string;
  /** The day of the exchange rates and who gave them. */
  rates_on?: string | null;
  rates_from?: string | null;
  since: string | null; // the first price the monitoring read, if it read one
  all: MarketPart;
  units: Partial<Record<string, MarketPart>>;
  groups: MarketGroup[];
  moves: Move[];
  openings: Opening[];
}
export const fetchMarket = (base = AGENT_DATA_URL) => fetchFile<MarketFile>("market.json", base);

