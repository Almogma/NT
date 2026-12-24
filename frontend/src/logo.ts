/**
 * The logo in the header, chosen by the owner. It is Bandai's logo of the game and belongs to its rights holders; the footer says on every page that the site is not theirs.
 * To swap it, replace logo.png in frontend/public (Naruto) or games/<game>/public, and "logo" in games/games.json. Set it to null and the header shows the site's own mark, public/icon.svg, again.
 * The app icon is made of the same picture, in the same folder: icon-192.png, icon-512.png and icon-maskable.png.
 */
import { game } from "./game";

export const logo = game.logo;
