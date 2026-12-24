import channelsJson from "../../data/channels.json";
import postsJson from "../../data/posts.json";
import type { Money, Verification } from "./data";

export interface Bilingual {
  en: string;
  he: string;
}

export type ChannelPlatform =
  | "facebook_group"
  | "facebook_page"
  | "instagram"
  | "discord"
  | "telegram"
  | "whatsapp"
  | "reddit"
  | "x"
  | "youtube"
  | "rss"
  | "newsletter"
  | "forum"
  | "marketplace"
  | "website";

/** A public page, account, group or feed where offers and news appear. */
export interface Channel {
  id: string;
  platform: ChannelPlatform;
  name: string;
  url: string;
  country: string | null;
  languages: string[];
  owner: "official" | "distributor" | "retailer" | "community" | "creator" | "marketplace";
  supplier: string | null;
  /** "bandai_tcg", "tcg", or the topic of a game in games/games.json. */
  topics: string[];
  uses: ("announcements" | "preorders" | "restocks" | "buy_sell" | "wholesale" | "discussion")[];
  /** What the platform permits, not what is running. */
  monitoring: "automatic" | "authorization" | "manual";
  monitoring_source: string | null;
  access: "public" | "join" | "unknown";
  audience: { count: number; as_of: string } | null;
  /** confirmed: the owner's own site links to it. backlog: still needs checking. */
  status: "confirmed" | "found" | "backlog";
  note: Bilingual | null;
  discovered_at: string;
  evidence: { text: string; text_he: string; url: string; checked_at: string }[];
}

export type PostKind =
  | "announcement"
  | "preorder"
  | "interest_list"
  | "allocation"
  | "restock"
  | "event"
  | "warning";

/** One real post. `also_at` holds the same news posted elsewhere. */
export interface Post {
  id: string;
  channel: string;
  url: string;
  also_at: string[];
  published_on: string | null;
  discovered_at: string;
  checked_at: string;
  language: string;
  /** A short quote in the source language, never the full post. */
  original: string;
  summary: Bilingual;
  products: string[];
  kind: PostKind;
  price: Money | null;
  unit: string | null;
  quantity: number | null;
  deposit: Money | null;
  deadline: string | null;
  status: Verification;
}

// The backend validates these files in CI (`python -m ntintel.dataset`).
export const channels = channelsJson as Channel[];
export const posts = postsJson as Post[];
