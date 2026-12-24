import { game } from "./game";

/**
 * The picture at the top of the Command Center, chosen by the owner. To swap it, replace public/cover.jpg and "cover" in games/games.json.
 * Set it to null and the site draws its own scene again. The credit is printed beside the picture, so it stays readable when the picture is small.
 */
export const cover = game.cover;
