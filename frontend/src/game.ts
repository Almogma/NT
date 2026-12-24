/** The card game this copy of the site is about. Every game is a build of its own with its own data, from the same code. See GAMES.md. */
import list from "../../games/games.json";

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
}

export const games = list as Game[];
export const game = games.find((g) => g.id === (import.meta.env.VITE_GAME || "naruto"))!;

/** The address of another game. A page that exists in every game stays open; a record of this game does not. */
export const gameHref = (to: Game, page: string): string => `${game.path ? "../" : "./"}${to.path}#/${page}`;
