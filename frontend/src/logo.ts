/**
 * The logo in the header, chosen by the owner. It is Bandai's logo of the game and belongs to its rights holders; the footer says on every page that the site is not theirs.
 * To swap it, replace public/logo.png and this line. Set it to null and the header shows the site's own mark, public/icon.svg, again.
 * The app icon is made of the same picture: public/icon-192.png, icon-512.png and icon-maskable.png.
 */
import { game } from "./game";

const LOGOS: Record<string, { src: string; width: number; height: number }> = { naruto: { src: "./logo.png", width: 480, height: 177 } };
export const logo: { src: string; width: number; height: number } | null = LOGOS[game.id] ?? null;
