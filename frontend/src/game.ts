/** The card game this copy of the site is about. Every game is a build of its own with its own data, from the same code. See GAMES.md. */
import list from "../../games/games.json";

/** How the drawn packages of a product look. */
export interface Theme {
  kanji: string;
  motif: "gust" | "bolt" | "dune" | "wave";
  /** Deep ground, main colour, light colour. */
  colours: [string, string, string];
}

export interface Look {
  /** The drawing at the top of the home page when there is no cover. */
  scene: "village" | "sea";
  /** One is picked for each set by its code. */
  themes: Theme[];
  by_code: Record<string, Theme>;
  by_kind: Record<string, Theme>;
  /** The codes of the products inside a kind that packs others together. */
  inside: Record<string, string[]>;
}

export interface Game {
  id: string;
  /** A planned game is shown in the switch, and has no page yet. */
  status: "ready" | "planned";
  name: { en: string; he: string };
  official_name: string;
  /** Where its files are in the repository. */
  data: string;
  /** Its folder beside Naruto's page, which is at the root. */
  path: string;
  /** Its folder on the live-data branch. Null while nothing monitors it, and then nothing is asked for. */
  live: string | null;
  /** What its product codes start with. */
  codes: string[];
  /** How channels.json calls it. */
  topic: string;
  /** How suppliers.json calls it. Null for Naruto, which has fields of its own there. */
  bandai_game: string | null;
  /** The product that forms start with. Null: the next release. */
  main_product: string | null;
  /** The releases counted down to on the home page. Null: the next one in each language. */
  launch: { en: string; ja: string } | null;
  /** An event worth marking on the way to the launch. */
  milestone: string | null;
  /** What the official eBay connector searches for. Empty: it does not run for this game. */
  ebay_queries: string[];
  look: Look | null;
  /** The owner's own choice of pictures. Null: the site's drawings. */
  logo: { src: string; width: number; height: number } | null;
  cover: { src: string; width: number; height: number; credit: string } | null;
  /** The copyright line of the sets' pictures. */
  picture_credit: string | null;
}

export const games = list as unknown as Game[];
export const game = games.find((g) => g.id === (import.meta.env.VITE_GAME || "naruto"))!;

/** The address of another game. A page that exists in every game stays open; a record of this game does not. */
export const gameHref = (to: Game, page: string): string => `${game.path ? "../" : "./"}${to.path}#/${page}`;
