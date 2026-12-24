import { game } from "./game";

/**
 * The picture at the top of the Command Center, chosen by the owner. To swap it, replace public/cover.jpg and these lines.
 * Set it to null and the site draws its own scene again. The credit is printed beside the picture, so it stays readable when the picture is small.
 */
type Cover = { src: string; width: number; height: number; credit: string };
const COVERS: Record<string, Cover> = { naruto: {
  src: "./cover.jpg", width: 480, height: 640,
  credit: "©岸本斉史 スコット／集英社・テレビ東京・ぴえろ ©2002 MASASHI KISHIMOTO ©2002 MASASHI KISHIMOTO / 2007 SHIPPUDEN All Rights Reserved.",
} };
export const cover: Cover | null = COVERS[game.id] ?? null;
