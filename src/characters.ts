// 女王工房 — 13 room-themed customer characters.
//
// One character per room type. All 13 types are on the player's
// redrawn character sheet (2026-12-17) and use that art, extracted
// as cutouts (charArt.ts): standard, stocking, corset, leather
// (silver hair, black leather outfit as redrawn), latex (sealed
// figure), maid, bunny, robot, office, miko, equestrian, vacuum
// (sealed figure in its vacuum bag) and vip. The five types not on
// the sheet (kigu, balloon, fursuit, ballet, mirror) were
// permanently deleted. A customer arrives in a school-uniform look
// (see drawUniformCharacter) and changes into the room character
// only inside her room; outside, preference reads from her bubble.
// VIP is the queen herself. Staff (cleaner/receptionist) are the
// redrawn sheet's staff characters too, so board and staff panel
// share one look.
//
// Sprites are 32x38 colour grids, painted with paintCharacter(); frame 1
// shifts the legs for the walking cycle.

import type { RoomType } from "./gameData";
import { CHARACTER_ART, UNIFORM_ART, UNIFORM_LOOKS, type UniformLook } from "./charArt";
import cleanerArt from "./assets/charart-cleaner.webp";
import receptionistArt from "./assets/charart-receptionist.webp";

export const CHAR_W = 32;
export const CHAR_H = 38;

type Grid = (string | null)[][];

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = c(((n >> 16) & 255) + amt);
  const g = c(((n >> 8) & 255) + amt);
  const b = c((n & 255) + amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

class Painter {
  g: Grid;
  constructor() {
    this.g = Array.from({ length: CHAR_H }, () =>
      Array<string | null>(CHAR_W).fill(null),
    );
  }
  px(x: number, y: number, color: string) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi >= 0 && xi < CHAR_W && yi >= 0 && yi < CHAR_H) {
      const row = this.g[yi];
      if (row) row[xi] = color;
    }
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) this.px(x + i, y + j, color);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, color);
      }
  }
  /** Trapezoid widening downward (dresses, skirts, hakama). */
  trap(cx: number, y0: number, y1: number, halfTop: number, halfBot: number, color: string) {
    for (let y = y0; y <= y1; y++) {
      const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
      const half = halfTop + (halfBot - halfTop) * t;
      for (let x = Math.round(cx - half); x <= cx + half; x++) this.px(x, y, color);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, color: string, w = 1) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      for (let a = 0; a < w; a++)
        for (let b = 0; b < w; b++) this.px(x + a, y + b, color);
    }
  }
  /** Glossy sheen: a soft light streak down the left side. */
  sheen(x: number, y0: number, y1: number, color: string) {
    for (let y = y0; y <= y1; y++) {
      this.px(x, y, color);
      if (y % 3 !== 2) this.px(x + 1, y, shade(color, -18));
    }
  }
  sparkle(x: number, y: number, color = "#ffe9a8") {
    this.px(x, y, color);
    this.px(x - 1, y, color);
    this.px(x + 1, y, color);
    this.px(x, y - 1, color);
    this.px(x, y + 1, color);
  }
}

const SKIN = "#f6d3ae";
const SKIN_SH = "#e0aa7e";
const BLUSH = "#e89aa8";
const MOUTH = "#b04a5a";
const GOLD = "#e8c268";
const BLACK = "#1c1a22";
const WHITE = "#f6f0e6";

/** Anime face centred at (16,13): big sparkle eyes, blush, small mouth. */
function face(p: Painter, eye: string, opts: { blush?: boolean; mouth?: string } = {}) {
  for (const ex of [12, 18]) {
    p.rect(ex, 12, 3, 4, "#ffffff");
    p.rect(ex, 12, 3, 4, eye);
    p.rect(ex + 1, 13, 1, 2, shade(eye, -46));
    p.px(ex, 12, "#ffffff");
    p.px(ex + 2, 14, "#ffffff");
    p.rect(ex, 11, 3, 1, shade(eye, -60)); // lash line
    p.px(ex - 1, 11, shade(eye, -60)); // lash flick
    p.px(ex + 3, 11, shade(eye, -60));
    p.rect(ex, 15, 3, 1, shade(eye, 52)); // lower iris light
  }
  if (opts.blush !== false) {
    p.rect(10, 15, 2, 1, BLUSH);
    p.rect(20, 15, 2, 1, BLUSH);
  }
  p.rect(15, 16, 2, 1, opts.mouth ?? MOUTH);
}

/** Head skin + hair. style: long | bob | twin | pony | bun | hime | none */
function head(
  p: Painter,
  hair: string,
  style: "long" | "bob" | "twin" | "pony" | "bun" | "hime",
  eye: string,
) {
  const hi = shade(hair, 40);
  const lo = shade(hair, -30);
  // back hair mass
  if (style === "long" || style === "hime") {
    p.ellipse(16, 12, 8.6, 8.6, hair);
    p.rect(7, 12, 3, 15, hair);
    p.rect(22, 12, 3, 15, hair);
    p.rect(7, 24, 3, 3, lo);
    p.rect(22, 24, 3, 3, lo);
  } else if (style === "twin") {
    p.ellipse(16, 11, 8.4, 8.2, hair);
    p.ellipse(6, 16, 2.8, 7, hair);
    p.ellipse(26, 16, 2.8, 7, hair);
    p.ellipse(6, 21, 2.2, 2.4, lo);
    p.ellipse(26, 21, 2.2, 2.4, lo);
  } else if (style === "pony") {
    p.ellipse(16, 11, 8.4, 8.2, hair);
    p.ellipse(25, 15, 2.8, 7.5, hair);
    p.ellipse(25, 20, 2.2, 2.6, lo);
  } else {
    p.ellipse(16, 11, 8.4, 8.2, hair);
    if (style === "bob") {
      p.rect(7, 11, 3, 8, hair);
      p.rect(22, 11, 3, 8, hair);
    }
    if (style === "bun") p.ellipse(16, 3.4, 3.4, 2.8, hair);
  }
  // face
  p.ellipse(16, 13, 6.4, 6.2, SKIN);
  p.ellipse(16, 17.6, 4.6, 2, SKIN);
  // fringe
  p.ellipse(16, 8.6, 7, 3.4, hair);
  p.rect(9, 8, 14, 2, hair);
  if (style === "hime") {
    p.rect(8, 9, 3, 9, hair);
    p.rect(21, 9, 3, 9, hair);
  }
  // shine + strand lines
  p.line(10, 5, 14, 4, hi, 1);
  p.line(10, 6, 13, 5, hi, 1);
  p.px(20, 5, hi);
  p.px(21, 6, hi);
  p.line(8.6, 9, 8.6, 17, hi, 1);
  p.line(23.4, 9, 23.4, 17, lo, 1);
  p.line(11, 4.4, 9.4, 7, hi, 1);
  face(p, eye);
}

/** Two legs + shoes; frame shifts them for the walk cycle. */
function legs(
  p: Painter,
  frame: number,
  legColor: string,
  shoe: string,
  opts: { bootTop?: number; sock?: string; heel?: boolean; legTop?: number } = {},
) {
  const top = opts.legTop ?? 29;
  const off = frame === 1 ? 1 : 0;
  for (const [i, cx] of [13, 19].entries()) {
    const dx = i === 0 ? off : -off;
    const x = cx - 2 + dx;
    p.rect(x, top, 4, 36 - top, legColor);
    p.rect(x, top, 1, 36 - top, shade(legColor, 26)); // sheen edge
    if (opts.bootTop !== undefined) {
      p.rect(x - 0, opts.bootTop, 4, 36 - opts.bootTop, shoe);
      p.rect(x, opts.bootTop, 1, 36 - opts.bootTop, shade(shoe, 34));
      p.rect(x - 1, opts.bootTop, 6, 1, shade(shoe, 18)); // boot cuff
    }
    if (opts.sock) p.rect(x, 33, 4, 3, opts.sock);
    // shoe
    p.rect(x - 1, 36, 6, 1, shoe);
    p.rect(x - 1, 37, 6, 1, shade(shoe, -26));
    if (opts.heel) p.rect(x + 4, 37, 1, 1, shade(shoe, -40));
    p.px(x, 36, shade(shoe, 52));
  }
}

/** Arms: sleeves from shoulders, skin/gloved hands. */
function arms(p: Painter, sleeve: string, hand = SKIN, raised = false) {
  p.line(10, 21, 7, 27, sleeve, 3);
  if (raised) p.line(22, 21, 26, 15, sleeve, 3);
  else p.line(22, 21, 25, 27, sleeve, 3);
  p.ellipse(7.5, 28, 1.6, 1.6, hand);
  if (raised) p.ellipse(27, 14, 1.6, 1.6, hand);
  else p.ellipse(25.5, 28, 1.6, 1.6, hand);
}

/** Dress body: bodice + flared skirt + belt + lace hem. */
function dress(
  p: Painter,
  main: string,
  opts: { skirt?: string; belt?: string; lace?: boolean; hemY?: number } = {},
) {
  const skirt = opts.skirt ?? main;
  p.trap(16, 19, 24, 5, 6, main);
  p.trap(16, 24, opts.hemY ?? 30, 6, 8.6, skirt);
  p.sheen(11, 20, 29, shade(main, 44));
  p.rect(21, 20, 2, 10, shade(main, -30));
  if (opts.belt) p.rect(10, 23, 13, 2, opts.belt);
  // skirt fold lines
  for (const fx of [12, 16, 20]) p.line(fx, 25, fx + (fx - 16) / 3, (opts.hemY ?? 30) - 1, shade(skirt, -34), 1);
  if (opts.lace) {
    for (let x = 8; x <= 24; x += 2) p.px(x, (opts.hemY ?? 30) + 1, WHITE);
    for (let x = 9; x <= 23; x += 2) p.px(x, (opts.hemY ?? 30), shade(WHITE, -28));
  }
}

function bow(p: Painter, cx: number, cy: number, color: string) {
  p.ellipse(cx - 2.4, cy, 2.2, 1.6, color);
  p.ellipse(cx + 2.4, cy, 2.2, 1.6, color);
  p.ellipse(cx, cy, 1.2, 1.2, shade(color, -30));
}

type Builder = (p: Painter, frame: number) => void;

const BUILDERS: Record<RoomType, Builder> = {
  // 普通客房 — casual guest girl, cardigan, plaid skirt, suitcase
  standard: (p, f) => {
    legs(p, f, SKIN, "#7a4a2e", { sock: WHITE });
    dress(p, "#e8dcc4", { skirt: "#8e3a4a", hemY: 29 });
    // plaid checks
    for (let y = 25; y <= 29; y += 2)
      for (let x = 9; x <= 23; x += 3) p.px(x, y, "#3f4a6e");
    p.rect(14, 19, 5, 5, "#f6f0e6"); // tee under cardigan
    p.rect(15, 21, 2, 2, "#c94f6d");
    arms(p, "#e8dcc4");
    head(p, "#8a5a34", "bob", "#5a3a22");
    p.rect(20, 6, 3, 2, "#c94f6d"); // hair clip
    // suitcase at her side
    p.rect(26, 27, 5, 9, "#b07a3e");
    p.rect(26, 27, 5, 1, "#d8a84e");
    p.rect(28, 27, 1, 9, "#7a4a24");
    p.line(27, 27, 27, 24, "#5a3a1e", 1);
    p.rect(26, 30, 2, 2, "#4ed8e8");
    p.rect(29, 33, 2, 2, "#ff8ab8");
  },

  // 黑絲高跟鞋 — black dress, black stockings, red heels, long dark hair
  stocking: (p, f) => {
    legs(p, f, "#26222e", "#c1273f", { heel: true });
    dress(p, "#241f2e", { belt: GOLD, lace: true });
    p.rect(13, 19, 7, 2, "#3a2e44");
    arms(p, "#241f2e");
    head(p, "#2c2430", "long", "#7a2e3e");
    p.sparkle(26, 22);
  },

  // 束腰蕾絲 — burgundy lace corset dress, long red hair
  corset: (p, f) => {
    legs(p, f, "#26222e", BLACK, { heel: true });
    dress(p, "#6e1a34", { skirt: "#57142a", lace: true });
    // corset lacing
    for (let y = 20; y <= 24; y++) {
      p.px(14, y, "#f0c8d8");
      p.px(18, y, "#f0c8d8");
      if (y % 2 === 0) p.rect(15, y, 3, 1, "#f0c8d8");
    }
    p.rect(10, 19, 13, 1, "#f0c8d8"); // lace neckline
    arms(p, "#6e1a34");
    head(p, "#a83a2e", "long", "#3e6e4e");
    bow(p, 22, 6, "#f0a8c8");
  },

  // 皮革 — full-body black leather suit, fully sealed hood (player design)
  leather: (p, f) => {
    const L = "#2a2833";
    const hi = "#8a8aa2";
    legs(p, f, L, "#100f14", { bootTop: 30 });
    // suit body
    p.trap(16, 19, 30, 5.4, 6.4, L);
    p.sheen(12, 20, 29, hi);
    p.rect(20, 20, 1, 10, "#2e2e3e");
    p.rect(15, 19, 2, 11, "#26262f"); // front zip
    for (let y = 20; y <= 29; y += 2) p.px(16, y, "#8a8a9e");
    p.rect(10, 24, 13, 2, "#0f0e13"); // belt
    p.rect(14, 24, 4, 2, GOLD); // buckle
    p.rect(15, 24, 2, 2, "#0f0e13");
    arms(p, L, L); // leather gloves
    p.rect(6, 25, 3, 1, "#3a3a4a"); // cuff straps
    p.rect(24, 25, 3, 1, "#3a3a4a");
    // sealed hood: smooth featureless head, seams + zip + strap
    p.ellipse(16, 12, 7.6, 8.4, L);
    p.ellipse(16, 17, 6, 3.4, L);
    p.sheen(11, 6, 17, hi);
    p.line(16, 4, 16, 19, "#2e2e3e", 1); // centre seam
    for (let y = 5; y <= 18; y += 2) p.px(15, y, "#55556a"); // stitching
    p.line(9, 10, 23, 10, "#26262f", 1); // brow seam
    p.rect(9, 18, 15, 2, "#0f0e13"); // collar strap
    p.rect(14, 18, 4, 2, "#8a8a9e"); // collar buckle
    p.rect(15, 18, 2, 2, "#0f0e13");
    // hood detail: ear covers, breathing valve, glossy crown streak
    p.ellipse(9.4, 12, 1.7, 2.4, "#23222c");
    p.ellipse(22.6, 12, 1.7, 2.4, "#23222c");
    p.ellipse(16, 15.6, 2.2, 1.4, "#23222c");
    p.px(15, 15, "#8a8a9e"); p.px(17, 15, "#8a8a9e"); p.px(16, 16, "#8a8a9e");
    p.line(11.5, 5.4, 14.5, 4.2, "#7a7a92", 1);
    // chest harness X + thigh strap buckles
    p.line(11, 20, 21, 24, "#55556a", 2);
    p.line(21, 20, 11, 24, "#55556a", 2);
    p.ellipse(16, 22, 1.5, 1.3, "#8a8a9e");
    p.rect(11, 29, 4, 1, "#3a3a4a"); p.rect(17, 29, 4, 1, "#3a3a4a");
    p.px(12, 29, GOLD); p.px(18, 29, GOLD);
  },

  // 乳膠/Zentai — glossy purple latex catsuit, cat-ear hood, tail
  latex: (p, f) => {
    const L = "#5e2e8e";
    // tail
    p.line(22, 28, 28, 30, L, 2);
    p.line(28, 30, 29, 25, L, 2);
    p.ellipse(29, 24, 1.6, 1.8, shade(L, 30));
    legs(p, f, L, "#2e1a4e", { heel: true });
    p.trap(16, 19, 30, 5.4, 6.6, L);
    p.sheen(12, 20, 29, "#b18cff");
    p.rect(15, 19, 2, 11, "#3e1e5e");
    p.rect(10, 24, 13, 2, "#2e1a4e");
    p.ellipse(16, 25, 1.4, 1.2, GOLD); // bell
    arms(p, L, L);
    // hood with cat ears, face inset
    p.ellipse(9, 4, 2.4, 3.2, L);
    p.ellipse(23, 4, 2.4, 3.2, L);
    p.ellipse(9, 5, 1.2, 1.8, "#ff8ab8");
    p.ellipse(23, 5, 1.2, 1.8, "#ff8ab8");
    p.ellipse(16, 12, 8, 8.4, L);
    p.sheen(10, 6, 16, "#b18cff");
    p.ellipse(16, 13.4, 5.8, 5.6, SKIN);
    face(p, "#5e2e8e");
    // glossy thigh bands, zip pull, arm sheen
    p.rect(11, 28, 4, 1, "#b18cff"); p.rect(17, 28, 4, 1, "#b18cff");
    p.ellipse(16, 20.4, 1.3, 1.5, GOLD);
    p.line(8, 22, 7, 26, "#d8c8ff", 1);
    p.line(24, 22, 25, 26, "#8a5ae8", 1);
  },

  // 女僕 — maid outfit, white apron, tea tray
  maid: (p, f) => {
    legs(p, f, SKIN, BLACK, { sock: WHITE });
    dress(p, "#26202e", { lace: true });
    p.trap(16, 21, 29, 3.6, 5.4, WHITE); // apron
    p.rect(13, 20, 7, 2, WHITE);
    bow(p, 16, 20, "#c1273f");
    arms(p, "#26202e");
    head(p, "#4a3226", "twin", "#6e4a2e");
    // headdress
    p.rect(10, 3, 13, 2, WHITE);
    for (let x = 10; x <= 22; x += 2) p.px(x, 2, WHITE);
    bow(p, 16, 4, "#26202e");
    // tea tray in left hand
    p.rect(1, 25, 10, 1, "#c8c8d8");
    p.rect(2, 26, 8, 1, "#8a8a9e");
    p.ellipse(5, 23, 2.6, 2, "#f6f0e6"); // teapot
    p.px(8, 22, "#f6f0e6");
    p.rect(4, 20, 3, 1, GOLD);
    p.rect(9, 23, 2, 2, "#f0c8d8"); // cup
  },

  // 兔女郎 — bunny ears, bow tie, white cuffs, black/pink outfit
  bunny: (p, f) => {
    p.ellipse(24, 27, 2.4, 2.4, WHITE); // cotton tail
    legs(p, f, "#3a2e3e", "#e85a8a", { heel: true });
    dress(p, "#1e1a26", { skirt: "#2e2438", hemY: 28 });
    p.rect(13, 19, 7, 3, "#e85a8a");
    p.rect(10, 24, 13, 1, "#e85a8a");
    arms(p, SKIN);
    p.rect(6, 25, 4, 2, WHITE); // cuffs
    p.rect(23, 25, 4, 2, WHITE);
    head(p, "#6e4a3a", "long", "#c94f6d");
    // ears
    for (const ex of [10.5, 21.5]) {
      p.ellipse(ex, 2.8, 2.4, 5.2, "#1e1a26");
      p.ellipse(ex, 3.2, 1.2, 3.8, "#ff8ab8");
    }
    bow(p, 16, 19, "#c1273f"); // bow tie
  },


  // 機器人 — robot maid, antenna/headphones, glowing blue eyes
  robot: (p, f) => {
    const M = "#d8dce8";
    legs(p, f, M, "#3a4a5e", {});
    p.rect(11, 32, 4, 1, "#4ed8e8");
    p.rect(17, 32, 4, 1, "#4ed8e8");
    dress(p, "#eef1f8", { skirt: "#c8d2e4", lace: true });
    p.trap(16, 21, 29, 3.6, 5.4, "#2b3a4e"); // dark apron panel
    p.ellipse(16, 22, 1.6, 1.4, "#4ed8e8"); // core light
    arms(p, M, "#8a94a8");
    // head: white shell, dark face screen, glowing eyes
    p.line(16, 4, 16, 1, "#8a94a8", 1);
    p.ellipse(16, 1.4, 1.6, 1.4, "#4ed8e8");
    p.ellipse(16, 12, 8.2, 8.2, M);
    p.sheen(10, 6, 16, "#ffffff");
    p.ellipse(7.6, 12, 2, 3.4, "#2b3a4e"); // headphone discs
    p.ellipse(24.4, 12, 2, 3.4, "#2b3a4e");
    p.ellipse(7.6, 12, 1, 1.8, "#4ed8e8");
    p.ellipse(24.4, 12, 1, 1.8, "#4ed8e8");
    p.ellipse(16, 13, 6, 5.8, "#141c28");
    for (const ex of [12, 18]) {
      p.rect(ex, 12, 3, 3, "#4ed8e8");
      p.px(ex + 1, 13, "#e8fbff");
    }
    p.rect(15, 16, 2, 1, "#4ed8e8");
    p.rect(11, 6, 11, 2, WHITE); // maid band
    for (let x = 11; x <= 21; x += 2) p.px(x, 5, WHITE);
  },



  // OL — blazer, pencil skirt, glasses, folder
  office: (p, f) => {
    legs(p, f, "#e8c8a8", BLACK, { heel: true });
    p.trap(16, 24, 30, 5.6, 5, "#4a4a56"); // pencil skirt
    p.trap(16, 19, 24, 5.4, 5.6, "#2e3a52"); // blazer
    p.trap(16, 19, 24, 2.2, 1.2, WHITE); // blouse V
    p.rect(10, 23, 13, 1, "#1e283c");
    arms(p, "#2e3a52");
    head(p, "#33261e", "bun", "#3a2e26");
    // glasses
    p.rect(11, 11, 5, 5, "#a88a6a");
    p.rect(12, 12, 3, 3, SKIN);
    p.rect(17, 11, 5, 5, "#a88a6a");
    p.rect(18, 12, 3, 3, SKIN);
    face(p, "#3a2e26");
    p.rect(15, 12, 2, 1, "#2b2b36");
    // folder under arm
    p.rect(24, 23, 6, 8, "#c94f6d");
    p.rect(24, 23, 6, 1, "#e88ab0");
    p.rect(25, 25, 4, 3, WHITE);
    // necklace, pocket square, skirt slit, bun pin, earring
    p.line(13, 19, 16, 21, GOLD, 1); p.line(19, 19, 16, 21, GOLD, 1);
    p.px(16, 21.4, "#4ed8e8");
    p.rect(19, 20, 2, 1, "#e88ab0");
    p.line(20, 27, 20, 30, "#2e2e38", 1);
    p.line(18, 2.6, 21, 1.4, GOLD, 1); p.px(21.4, 1.2, "#c1273f");
    p.px(22.6, 14, GOLD); p.px(22.6, 15, GOLD);
  },

  // 巫女 — red-white shrine maiden, gohei wand
  miko: (p, f) => {
    legs(p, f, WHITE, "#8e2438", { legTop: 32 });
    p.trap(16, 23, 33, 5.6, 8.4, "#c1273f"); // hakama
    p.sheen(11, 24, 32, "#e85a6e");
    p.trap(16, 19, 23, 5.4, 5.6, WHITE);
    p.line(12, 19, 16, 23, "#c1273f", 2); // collar trim
    p.line(20, 19, 16, 23, "#c1273f", 2);
    p.rect(10, 23, 13, 2, "#8e1224");
    bow(p, 16, 24, GOLD);
    arms(p, WHITE);
    head(p, "#241e26", "hime", "#8e2438");
    bow(p, 21, 5, "#c1273f");
    // gohei wand in right hand
    p.line(26, 28, 28, 16, "#8a5a34", 1);
    p.rect(26, 9, 5, 3, WHITE);
    p.rect(27, 12, 3, 3, WHITE);
    p.rect(26, 15, 5, 2, WHITE);
    p.px(28, 10, "#e8dcc4");
  },

  // 馬術 — helmet, jacket, white breeches, tall boots, crop
  equestrian: (p, f) => {
    legs(p, f, "#f0ece2", "#241c16", { bootTop: 31 });
    p.trap(16, 24, 29, 5.6, 5.4, "#f0ece2"); // breeches
    p.trap(16, 19, 25, 5.4, 5.6, "#2e4a3a"); // jacket
    p.trap(16, 19, 23, 2, 1, WHITE);
    p.rect(15, 20, 2, 2, "#c1273f"); // stock tie
    for (let y = 21; y <= 24; y += 2) p.px(18, y, GOLD);
    arms(p, "#2e4a3a", "#5a3a22"); // gloves
    head(p, "#5a3a22", "pony", "#3a5a3e");
    // helmet over hair
    p.ellipse(16, 7.4, 8, 4.6, "#1e1a22");
    p.sheen(11, 4.6, 8, "#8a8aa2");
    p.rect(8, 9.6, 17, 1.6, "#1e1a22");
    p.rect(15, 3, 2, 7, "#2e2a36");
    // riding crop
    p.line(26, 28, 30, 18, "#5a3a22", 1);
    p.rect(29, 16, 2, 3, "#2b2b36");
    // helmet chin strap, glove cuffs, boot bands, jacket tail
    p.line(10, 11, 14, 17, "#3a3a46", 1);
    p.rect(6, 25, 3, 1, GOLD); p.rect(24, 25, 3, 1, GOLD);
    p.rect(11, 31, 4, 1, GOLD); p.rect(17, 31, 4, 1, GOLD);
    p.trap(16, 25, 28, 5.6, 6.4, "#243c2e");
  },



  // 真空床 — glossy black latex outfit, purple sheen, ring collar
  vacuum: (p, f) => {
    const L = "#352a52";
    legs(p, f, L, "#14101e", { bootTop: 31 });
    p.trap(16, 19, 30, 5.4, 6.6, L);
    p.sheen(12, 20, 29, "#b18cff");
    p.rect(20, 20, 1, 10, "#3e3460");
    p.rect(10, 24, 13, 2, "#14101e");
    p.ellipse(16, 25, 1.6, 1.2, "#b18cff");
    arms(p, L, L);
    head(p, "#3a2e56", "long", "#7a4ae8");
    p.rect(11, 18, 11, 2, "#14101e"); // high collar
    p.ellipse(16, 19, 1.6, 1.2, "#c8c8d8"); // ring
    p.sparkle(26, 14, "#d8c8ff");
    // front zip teeth, thigh strap buckles, boot shine, hair waves
    for (let y = 20; y <= 29; y += 2) p.px(16, y, "#8a8a9e");
    p.rect(11, 29, 4, 1, "#3e3460"); p.rect(17, 29, 4, 1, "#3e3460");
    p.px(12, 29, "#c8c8d8"); p.px(18, 29, "#c8c8d8");
    p.line(12, 32, 12, 35, "#b18cff", 1); p.line(18, 32, 18, 35, "#b18cff", 1);
    p.line(8.6, 9, 8.6, 20, "#6e5a9e", 1);
    p.line(23.4, 9, 23.4, 20, "#241c3a", 1);
  },

  // 女王VIP — the queen herself: crown, orange hair, red-black corset
  vip: (p, f) => {
    legs(p, f, "#26222e", "#c1273f", { heel: true });
    dress(p, "#a31630", { skirt: "#8e1224", lace: true });
    // black corset panel + gold lacing
    p.trap(16, 20, 25, 3.6, 4.4, BLACK);
    for (let y = 21; y <= 24; y++) {
      p.px(14, y, GOLD);
      p.px(18, y, GOLD);
    }
    arms(p, SKIN);
    head(p, "#d95f26", "long", "#2e5aa8");
    // choker with gems
    p.rect(12, 18, 9, 2, BLACK);
    p.px(13, 19, GOLD);
    p.px(19, 19, GOLD);
    p.ellipse(16, 19, 1.2, 1, "#c1273f");
    // crown
    p.rect(11, 3, 11, 3, GOLD);
    for (const x of [11, 14, 17, 20]) p.rect(x, 1, 2, 2, GOLD);
    p.px(12, 4, "#c1273f");
    p.px(16, 4, "#4ed8e8");
    p.px(20, 4, "#c1273f");
    p.sparkle(25, 8);
  },
};

const cache = new Map<string, Grid>();

export function characterGrid(type: RoomType, frame: 0 | 1 = 0): Grid {
  const key = `${type}-${frame}`;
  let grid = cache.get(key);
  if (!grid) {
    const p = new Painter();
    BUILDERS[type](p, frame);
    grid = p.g;
    cache.set(key, grid);
  }
  return grid;
}

/**
 * Paint a character with its feet at (cx, bottomY); scale = logical px
 * per sprite pixel. flip mirrors horizontally (walking left).
 */
export function paintCharacter(
  ctx: CanvasRenderingContext2D,
  type: RoomType,
  cx: number,
  bottomY: number,
  scale: number,
  opts: {
    frame?: 0 | 1;
    flip?: boolean;
    outline?: boolean;
    /** Horizontal squeeze so code sprites share the sheet art's slimmer
     *  proportions instead of reading as wide chibi blocks. */
    scaleX?: number;
    /** Per-cell vertical gloss gradient (used for the hi-res prerender). */
    smooth?: boolean;
  } = {},
) {
  const grid = characterGrid(type, opts.frame ?? 0);
  const sx = scale * (opts.scaleX ?? 1);
  const paint = (colorOf: (c: string) => string, dx: number, dy: number) => {
    const x0 = cx - (CHAR_W * sx) / 2 + dx;
    const y0 = bottomY - CHAR_H * scale + dy;
    for (let ry = 0; ry < CHAR_H; ry++) {
      const row = grid[ry];
      if (!row) continue;
      for (let rx = 0; rx < CHAR_W; rx++) {
        const c = row[rx];
        if (!c) continue;
        const px = opts.flip ? x0 + (CHAR_W - 1 - rx) * sx : x0 + rx * sx;
        const py = y0 + ry * scale;
        if (opts.smooth && dx === 0 && dy === 0) {
          const grad = ctx.createLinearGradient(px, py, px + sx, py + scale);
          grad.addColorStop(0, shade(c, 34));
          grad.addColorStop(0.45, c);
          grad.addColorStop(1, shade(c, -30));
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = colorOf(c);
        }
        ctx.fillRect(px, py, sx + 0.02, scale + 0.02);
      }
    }
  };
  if (opts.outline) {
    for (const [dx, dy] of [[-sx, 0], [sx, 0], [0, -scale], [0, scale]] as const)
      paint(() => "#141017", dx, dy);
  }
  paint((c) => c, 0, 0);
}

const spriteCache = new Map<string, HTMLCanvasElement>();

/** Hi-res glossy prerender of a code sprite, cached per type/frame/flip. */
function prerenderSprite(
  type: RoomType,
  frame: 0 | 1,
  flip: boolean,
): HTMLCanvasElement {
  const key = `${type}-${frame}-${flip ? 1 : 0}`;
  let canvas = spriteCache.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 304;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const vector = VECTOR_BUILDERS[type];
      if (vector) {
        if (flip) {
          ctx.translate(224, 0);
          ctx.scale(-1, 1);
        }
        vector(ctx, frame);
      } else {
        paintCharacter(ctx, type, 112, 302, 7.9, {
          frame,
          flip,
          outline: true,
          scaleX: 0.8,
          smooth: true,
        });
      }
    }
    spriteCache.set(key, canvas);
  }
  return canvas;
}

const artImages = new Map<RoomType, HTMLImageElement>();
// Preload every cutout at import so a guest never flashes the
// code-drawn loading fallback (which for leather/latex/office/
// equestrian/vacuum is the superseded pre-redraw design).
for (const [type, src] of Object.entries(CHARACTER_ART)) {
  const img = new Image();
  img.src = src;
  artImages.set(type as RoomType, img);
}

/**
 * Which way each character's artwork natively faces on screen:
 * +1 = toward screen-right, -1 = toward screen-left. Re-audited per
 * artwork for the player's redrawn sheet (2026-12-17) from its own
 * cues — face/body turn, gaze, and which side the hair mass trails
 * on (hair trails BEHIND the facing direction):
 * - standard, maid: profile poses facing right, ponytail (and the
 *   standard guest's suitcase) trailing left → +1.
 * - stocking, corset, leather, office, miko, vip: face and body
 *   turned screen-left, hair mass / ornament / dress train trailing
 *   screen-right → -1, so walking right must flip them or they
 *   moonwalk (the player-reported backwards-walking bug). Leather
 *   and office changed from +1: their redrawn art is a left-turned
 *   three-quarter pose, not the old front-facing code sprite.
 * - latex, bunny, robot, equestrian, vacuum: near-front redrawn
 *   art, but the face/body still turn screen-LEFT (hair mass and
 *   ornaments trailing screen-right, toes pointing left) → -1.
 *   These five were wrongly recorded as +1 in the first audit, so
 *   they moonwalked in both directions; live frame sequences of a
 *   guest walking screen-right with the unflipped sprite confirmed
 *   the leftward read (2026-12-17 player report).
 */
const NATIVE_FACING: Record<RoomType, 1 | -1> = {
  standard: 1,
  stocking: -1,
  corset: -1,
  leather: -1,
  latex: -1,
  maid: 1,
  bunny: -1,
  robot: -1,
  office: -1,
  miko: -1,
  equestrian: -1,
  vacuum: -1,
  vip: -1,
};

/** Native facing per room character art, for DOM overlays (room
 *  panel occupants) that mirror with CSS instead of canvas. */
export const CHARACTER_NATIVE_FACING = NATIVE_FACING;

/**
 * Draw a character with feet at (cx, bottomY) and the given height in
 * logical px. Every type draws its extracted redrawn-sheet cutout
 * art. Until a cutout image loads, the code sprite stands in
 * (cutouts are preloaded at import, so this is only the first
 * moments).
 *
 * `facing` is the SCREEN-space direction of travel (+1 right, -1 left);
 * the sprite is mirrored whenever that differs from the artwork's
 * native facing, so every character walks face-first. `flip` forces a
 * mirror regardless (kept for static previews).
 */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  type: RoomType,
  cx: number,
  bottomY: number,
  height: number,
  opts: { frame?: 0 | 1; flip?: boolean; facing?: 1 | -1 } = {},
) {
  const flip =
    opts.flip ?? (opts.facing !== undefined && opts.facing !== NATIVE_FACING[type]);
  const src = CHARACTER_ART[type];
  if (src) {
    let img = artImages.get(type);
    if (!img) {
      img = new Image();
      img.src = src;
      artImages.set(type, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      const w = (img.naturalWidth / img.naturalHeight) * height;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      if (flip) {
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, -w / 2, bottomY - height, w, height);
      } else {
        ctx.drawImage(img, cx - w / 2, bottomY - height, w, height);
      }
      ctx.restore();
      return;
    }
  }
  const sprite = prerenderSprite(type, opts.frame ?? 0, flip);
  const w = (sprite.width / sprite.height) * height;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sprite, cx - w / 2, bottomY - height, w, height);
  ctx.restore();
}

// ---------- arrival school-uniform looks ----------
// New guests arrive in one of the three uniform looks from the
// player's redrawn character sheet （校服・經典 / 校服・現代 /
// 校服・休閒， 2026-12-17), and only change into the room outfit
// once inside their room. Native facing: all three are near-front
// but face/body turn screen-LEFT — the hair ornament and the bulk
// of the hair mass sit on the screen-right because they trail
// BEHIND the facing direction, and the shoe toes point left — so
// all three natively face left (-1). They were wrongly recorded
// as +1 (ornament side mistaken for the facing side), which made
// every arriving guest moonwalk screen-right into reception and
// screen-left back out; confirmed against live sequential frames
// after the player's 2026-12-17 report. drawUniformCharacter
// mirrors a look whenever the screen-space travel direction
// differs from its native facing, so every look walks face-first
// on every leg (entrance → reception → room, and room →
// reception → exit). Preloaded at import so the first guest never
// flashes a fallback.
const UNIFORM_NATIVE_FACING: Record<UniformLook, 1 | -1> = {
  classic: -1,
  modern: -1,
  casual: -1,
};
const uniformImages = new Map<UniformLook, HTMLImageElement>();
for (const look of UNIFORM_LOOKS) {
  const img = new Image();
  img.src = UNIFORM_ART[look];
  uniformImages.set(look, img);
}

export function drawUniformCharacter(
  ctx: CanvasRenderingContext2D,
  look: UniformLook,
  cx: number,
  bottomY: number,
  height: number,
  opts: { facing?: 1 | -1 } = {},
) {
  const img = uniformImages.get(look);
  if (!img || !img.complete || img.naturalWidth === 0) {
    // Art still loading (first moments only): stand-in so the guest is
    // never invisible.
    drawCharacter(ctx, "standard", cx, bottomY, height, { facing: opts.facing });
    return;
  }
  const w = (img.naturalWidth / img.naturalHeight) * height;
  const flip =
    opts.facing !== undefined && opts.facing !== UNIFORM_NATIVE_FACING[look];
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (flip) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, bottomY - height, w, height);
  } else {
    ctx.drawImage(img, cx - w / 2, bottomY - height, w, height);
  }
  ctx.restore();
}

// ---------- vector illustration for the sheet-less characters ----------
// Drawn at hi-res with smooth shapes, gradients and strand detail so the
// ten code characters share the sheet art's proportions and gloss level:
// big head, long glossy hair, slim body, signature props.

type VCtx = CanvasRenderingContext2D;

function vEllipse(ctx: VCtx, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}
function vGrad(ctx: VCtx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function vTrap(ctx: VCtx, cx: number, y0: number, y1: number, ht: number, hb: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.moveTo(cx - ht, y0);
  ctx.lineTo(cx + ht, y0);
  ctx.quadraticCurveTo(cx + hb, (y0 + y1) / 2, cx + hb, y1);
  ctx.quadraticCurveTo(cx, y1 + 10, cx - hb, y1);
  ctx.quadraticCurveTo(cx - hb, (y0 + y1) / 2, cx - ht, y0);
  ctx.fillStyle = fill;
  ctx.fill();
}
function vLine(ctx: VCtx, x0: number, y0: number, x1: number, y1: number, color: string, w: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.stroke();
}
function vBow(ctx: VCtx, x: number, y: number, s: number, color: string) {
  vEllipse(ctx, x - s, y, s, s * 0.66, color);
  vEllipse(ctx, x + s, y, s, s * 0.66, color);
  vEllipse(ctx, x, y, s * 0.45, s * 0.45, shade(color, -34));
}
function vFace(ctx: VCtx, eye: string, opts: { skin?: string; mouth?: string } = {}) {
  const skin = opts.skin ?? "#f8d8b8";
  vEllipse(ctx, 112, 96, 47, 46, skin);
  vEllipse(ctx, 112, 128, 30, 18, skin);
  for (const ex of [90, 134]) {
    vEllipse(ctx, ex, 102, 12, 17, "#ffffff");
    const g = vGrad(ctx, ex, 86, ex, 120, [[0, shade(eye, 46)], [0.55, eye], [1, shade(eye, -52)]]);
    ctx.beginPath();
    ctx.ellipse(ex, 103, 10.5, 15.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    vEllipse(ctx, ex, 106, 4.6, 7, "#1c1420");
    vEllipse(ctx, ex - 3.4, 95, 3.6, 4.6, "#ffffff");
    vEllipse(ctx, ex + 3.6, 111, 2.2, 2.8, "#ffffff");
    ctx.beginPath();
    ctx.ellipse(ex, 100, 13, 18, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.strokeStyle = "#241a20";
    ctx.lineWidth = 4.4;
    ctx.stroke();
    vLine(ctx, ex - 12, 92, ex - 17, 87, "#241a20", 3.4);
    vLine(ctx, ex + 12, 92, ex + 17, 87, "#241a20", 3.4);
  }
  vEllipse(ctx, 76, 120, 10, 5.4, "rgba(232,130,150,0.55)");
  vEllipse(ctx, 148, 120, 10, 5.4, "rgba(232,130,150,0.55)");
  ctx.beginPath();
  ctx.ellipse(112, 126, 5.4, 3.4, 0, 0, Math.PI);
  ctx.fillStyle = opts.mouth ?? "#b04a5a";
  ctx.fill();
}
function vHairBack(ctx: VCtx, hair: string, style: "long" | "twin" | "pony" | "bob") {
  const g = vGrad(ctx, 60, 30, 170, 220, [[0, shade(hair, 38)], [0.5, hair], [1, shade(hair, -36)]]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(112, 92, 58, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  if (style === "long") {
    vTrap(ctx, 62, 92, 216, 17, 13, g);
    vTrap(ctx, 162, 92, 216, 17, 13, g);
  } else if (style === "twin") {
    vTrap(ctx, 48, 84, 196, 18, 12, g);
    vTrap(ctx, 176, 84, 196, 18, 12, g);
  } else if (style === "pony") {
    vTrap(ctx, 168, 76, 204, 19, 12, g);
  } else {
    vTrap(ctx, 62, 92, 158, 16, 14, g);
    vTrap(ctx, 162, 92, 158, 16, 14, g);
  }
}
function vFringe(ctx: VCtx, hair: string) {
  const g = vGrad(ctx, 60, 36, 170, 96, [[0, shade(hair, 44)], [1, shade(hair, -18)]]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(112, 66, 54, 34, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(150, 92, 134, 76);
  ctx.quadraticCurveTo(122, 94, 112, 78);
  ctx.quadraticCurveTo(102, 94, 90, 76);
  ctx.quadraticCurveTo(74, 92, 58, 66);
  ctx.fill();
  // glossy strand strokes
  ctx.strokeStyle = shade(hair, 72);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const [x0, x1] of [[76, 68], [92, 88], [132, 138], [148, 156]] as const) {
    ctx.beginPath();
    ctx.moveTo(x0, 48);
    ctx.quadraticCurveTo(x0 - 4, 66, x1, 80);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(88, 52, 22, 8, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fill();
}
function vLegs(ctx: VCtx, frame: number, leg: string, shoe: string, opts: { bootY?: number; heel?: boolean; sock?: string } = {}) {
  const off = frame === 1 ? 5 : 0;
  for (const [i, cx] of [98, 126].entries()) {
    const dx = i === 0 ? off : -off;
    const g = vGrad(ctx, cx - 9, 0, cx + 9, 0, [[0, shade(leg, 30)], [0.5, leg], [1, shade(leg, -30)]]);
    vTrap(ctx, cx + dx, 206, 282, 10, 7.4, g);
    if (opts.bootY) {
      const bg = vGrad(ctx, cx - 10, 0, cx + 10, 0, [[0, shade(shoe, 44)], [0.5, shoe], [1, shade(shoe, -34)]]);
      vTrap(ctx, cx + dx, opts.bootY, 288, 10.6, 8.6, bg);
    }
    if (opts.sock) vTrap(ctx, cx + dx, 262, 284, 8.4, 7.6, opts.sock);
    // shoe
    ctx.beginPath();
    ctx.ellipse(cx + dx + 2, 290, 14, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(shoe, 16);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + dx + 2, 294, 14, 5, 0, 0, Math.PI);
    ctx.fillStyle = shade(shoe, -36);
    ctx.fill();
    if (opts.heel) vLine(ctx, cx + dx + 12, 290, cx + dx + 13, 300, shade(shoe, -30), 4);
    vEllipse(ctx, cx + dx - 4, 287, 4, 2.2, "rgba(255,255,255,0.5)");
  }
}
function vArms(ctx: VCtx, sleeve: string, hand = "#f8d8b8", raised = false) {
  vLine(ctx, 84, 158, 62, 202, sleeve, 17);
  vEllipse(ctx, 60, 208, 9, 10, hand);
  if (raised) {
    vLine(ctx, 140, 158, 168, 116, sleeve, 17);
    vEllipse(ctx, 171, 110, 9, 10, hand);
  } else {
    vLine(ctx, 140, 158, 162, 202, sleeve, 17);
    vEllipse(ctx, 164, 208, 9, 10, hand);
  }
}
function vDress(ctx: VCtx, main: string, skirt: string, opts: { lace?: boolean; belt?: string; hemY?: number } = {}) {
  const hemY = opts.hemY ?? 222;
  vTrap(ctx, 112, 146, 182, 30, 36, vGrad(ctx, 76, 146, 150, 190, [[0, shade(main, 36)], [0.55, main], [1, shade(main, -36)]]));
  vTrap(ctx, 112, 178, hemY, 36, 56, vGrad(ctx, 56, 178, 170, hemY, [[0, shade(skirt, 34)], [0.55, skirt], [1, shade(skirt, -38)]]));
  ctx.strokeStyle = shade(skirt, -44);
  ctx.lineWidth = 2.4;
  for (const fx of [84, 100, 124, 140]) {
    ctx.beginPath();
    ctx.moveTo(fx, 186);
    ctx.quadraticCurveTo(fx + (fx - 112) / 3, 204, fx + (fx - 112) / 2, hemY - 4);
    ctx.stroke();
  }
  if (opts.belt) {
    ctx.fillStyle = opts.belt;
    ctx.fillRect(78, 176, 68, 9);
  }
  if (opts.lace) {
    ctx.fillStyle = "#f6f0e6";
    for (let x = 62; x <= 162; x += 11) vEllipse(ctx, x, hemY + 3, 6, 4.6, "#f6f0e6");
  }
  vEllipse(ctx, 88, 162, 12, 26, "rgba(255,255,255,0.16)");
}

const VECTOR_BUILDERS: Partial<Record<RoomType, (ctx: VCtx, frame: number) => void>> = {
  // 皮革 — full-body glossy black leather, fully sealed hood
  leather: (ctx, f) => {
    const L = "#2e2c38";
    vLegs(ctx, f, L, "#1c1a24", { bootY: 238 });
    vTrap(ctx, 112, 146, 224, 32, 40, vGrad(ctx, 72, 146, 154, 224, [[0, "#55556a"], [0.4, L], [1, "#17161e"]]));
    vArms(ctx, L, "#23222c");
    // harness X, belt, buckles, zip
    vLine(ctx, 84, 156, 140, 186, "#101016", 11);
    vLine(ctx, 140, 156, 84, 186, "#101016", 11);
    vEllipse(ctx, 112, 171, 9, 8, "#a8a8bc");
    ctx.fillStyle = "#101016";
    ctx.fillRect(76, 192, 72, 11);
    ctx.fillStyle = "#d4a94e";
    ctx.fillRect(102, 193, 20, 9);
    ctx.fillStyle = "#101016";
    ctx.fillRect(108, 195, 8, 5);
    vLine(ctx, 112, 146, 112, 224, "#4a4a5e", 3);
    for (let y = 152; y <= 218; y += 9) vEllipse(ctx, 112, y, 2, 2, "#a8a8bc");
    vEllipse(ctx, 88, 176, 9, 34, "rgba(255,255,255,0.20)");
    // sealed hood: smooth glossy head, seams, ear covers, valve, collar
    vEllipse(ctx, 112, 94, 52, 54, vGrad(ctx, 62, 40, 166, 150, [[0, "#5e5e74"], [0.45, "#2e2c38"], [1, "#14131a"]]) as unknown as string);
    ctx.beginPath();
    ctx.moveTo(112, 42);
    ctx.quadraticCurveTo(106, 94, 112, 146);
    ctx.strokeStyle = "#55556a";
    ctx.lineWidth = 2.6;
    ctx.stroke();
    for (let y = 52; y <= 138; y += 11) vEllipse(ctx, 105, y, 1.8, 1.8, "#8a8aa2");
    vEllipse(ctx, 63, 98, 10, 16, "#23222c");
    vEllipse(ctx, 161, 98, 10, 16, "#23222c");
    vEllipse(ctx, 112, 122, 14, 9, "#23222c");
    for (const [x, y] of [[106, 120], [112, 124], [118, 120]] as const) vEllipse(ctx, x, y, 2.4, 2.4, "#a8a8bc");
    ctx.beginPath();
    ctx.ellipse(88, 62, 24, 10, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    ctx.fill();
    ctx.fillStyle = "#101016";
    ctx.fillRect(78, 140, 68, 12);
    ctx.fillStyle = "#a8a8bc";
    ctx.fillRect(102, 141, 20, 10);
    ctx.fillStyle = "#101016";
    ctx.fillRect(108, 144, 8, 4);
  },
  // 乳膠 — glossy purple catsuit, cat-ear hood, tail
  latex: (ctx, f) => {
    const L = "#6e3aa8";
    ctx.beginPath();
    ctx.moveTo(146, 214);
    ctx.quadraticCurveTo(196, 226, 192, 168);
    ctx.strokeStyle = L;
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    ctx.stroke();
    vEllipse(ctx, 192, 162, 10, 12, "#b18cff");
    vLegs(ctx, f, L, "#2e1a4e", { heel: true });
    vTrap(ctx, 112, 146, 224, 32, 42, vGrad(ctx, 72, 146, 154, 224, [[0, "#a87ae8"], [0.45, L], [1, "#3e1e5e"]]));
    vArms(ctx, L, L);
    vLine(ctx, 112, 150, 112, 220, "#3e1e5e", 4);
    ctx.fillStyle = "#2e1a4e";
    ctx.fillRect(78, 192, 68, 10);
    vEllipse(ctx, 112, 197, 9, 8, "#e8c268");
    vEllipse(ctx, 88, 176, 9, 34, "rgba(255,255,255,0.26)");
    for (const ex of [74, 150]) {
      ctx.beginPath();
      ctx.moveTo(ex - 16, 66);
      ctx.quadraticCurveTo(ex, 6, ex + 16, 66);
      ctx.closePath();
      ctx.fillStyle = L;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - 8, 60);
      ctx.quadraticCurveTo(ex, 26, ex + 8, 60);
      ctx.closePath();
      ctx.fillStyle = "#ff8ab8";
      ctx.fill();
    }
    vEllipse(ctx, 112, 94, 56, 54, vGrad(ctx, 58, 40, 168, 150, [[0, "#a87ae8"], [0.5, L], [1, "#3e1e5e"]]) as unknown as string);
    vFace(ctx, "#6e3aa8");
    vEllipse(ctx, 84, 56, 20, 8, "rgba(255,255,255,0.30)");
  },
  // OL — blazer, pencil skirt, glasses, folder
  office: (ctx, f) => {
    vHairBack(ctx, "#33261e", "bob");
    vEllipse(ctx, 112, 34, 20, 17, "#33261e");
    vLegs(ctx, f, "#f0d0ae", "#1c1a22", { heel: true });
    vTrap(ctx, 112, 182, 228, 36, 32, vGrad(ctx, 76, 182, 150, 228, [[0, "#6a6a7a"], [0.55, "#4a4a56"], [1, "#2c2c36"]]));
    vTrap(ctx, 112, 146, 188, 34, 37, vGrad(ctx, 74, 146, 152, 190, [[0, "#4a5a7c"], [0.55, "#2e3a52"], [1, "#1a2336"]]));
    vTrap(ctx, 112, 148, 184, 15, 7, "#f6f0e6");
    vLine(ctx, 96, 150, 108, 182, "#1a2336", 5);
    vLine(ctx, 128, 150, 116, 182, "#1a2336", 5);
    vArms(ctx, "#2e3a52");
    // folder
    ctx.save();
    ctx.translate(168, 196);
    ctx.rotate(0.16);
    ctx.fillStyle = "#c94f6d";
    ctx.fillRect(-17, -26, 36, 52);
    ctx.fillStyle = "#e88ab0";
    ctx.fillRect(-17, -26, 36, 7);
    ctx.fillStyle = "#f6f0e6";
    ctx.fillRect(-10, -12, 22, 20);
    ctx.restore();
    vFace(ctx, "#3a2e26");
    vFringe(ctx, "#33261e");
    ctx.strokeStyle = "#a88a6a";
    ctx.lineWidth = 3.6;
    for (const ex of [90, 134]) {
      ctx.beginPath();
      ctx.ellipse(ex, 102, 17, 19, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    vLine(ctx, 107, 100, 117, 100, "#a88a6a", 3.4);
    vLine(ctx, 96, 150, 112, 162, "#d4a94e", 2.4);
    vLine(ctx, 128, 150, 112, 162, "#d4a94e", 2.4);
    vEllipse(ctx, 112, 164, 4, 5, "#4ed8e8");
  },
  // 馬術 — helmet, green jacket, white breeches, tall boots, crop
  equestrian: (ctx, f) => {
    vHairBack(ctx, "#5a3a22", "pony");
    vLegs(ctx, f, "#f0ece2", "#241c16", { bootY: 240 });
    vTrap(ctx, 112, 184, 224, 36, 33, "#f0ece2");
    vTrap(ctx, 112, 146, 192, 34, 38, vGrad(ctx, 74, 146, 152, 194, [[0, "#4a7a5e"], [0.55, "#2e4a3a"], [1, "#1a2e24"]]));
    vTrap(ctx, 112, 148, 178, 13, 6, "#f6f0e6");
    vBow(ctx, 112, 154, 8, "#c1273f");
    for (let y = 164; y <= 186; y += 11) vEllipse(ctx, 126, y, 3, 3, "#e8c268");
    vArms(ctx, "#2e4a3a", "#5a3a22");
    vLine(ctx, 164, 206, 196, 142, "#5a3a22", 4.4);
    vLine(ctx, 196, 142, 200, 128, "#2b2b36", 6);
    vFace(ctx, "#3a5a3e");
    // helmet
    ctx.beginPath();
    ctx.ellipse(112, 72, 56, 40, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(168, 84, 112, 86);
    ctx.quadraticCurveTo(56, 84, 56, 72);
    ctx.fillStyle = vGrad(ctx, 58, 34, 168, 88, [[0, "#55556a"], [0.5, "#23222c"], [1, "#100f14"]]);
    ctx.fill();
    ctx.fillStyle = "#100f14";
    ctx.fillRect(52, 80, 120, 8);
    vEllipse(ctx, 86, 52, 20, 7, "rgba(255,255,255,0.32)");
    vLine(ctx, 70, 86, 92, 128, "#3a3a46", 4);
  },
  // 真空床 — glossy black-purple latex, ring collar, long dark hair
  vacuum: (ctx, f) => {
    const L = "#3a2e56";
    vHairBack(ctx, "#241c3a", "long");
    vLegs(ctx, f, L, "#1c162c", { bootY: 242 });
    vTrap(ctx, 112, 146, 226, 32, 42, vGrad(ctx, 72, 146, 154, 226, [[0, "#7a62b8"], [0.45, L], [1, "#1c162c"]]));
    vArms(ctx, L, L);
    vLine(ctx, 112, 150, 112, 222, "#8a8aa2", 3);
    for (let y = 156; y <= 216; y += 10) vEllipse(ctx, 112, y, 2, 2, "#c8c8d8");
    ctx.fillStyle = "#1c162c";
    ctx.fillRect(78, 194, 68, 10);
    vEllipse(ctx, 112, 199, 9, 8, "#b18cff");
    vEllipse(ctx, 88, 178, 9, 34, "rgba(255,255,255,0.24)");
    vFace(ctx, "#7a4ae8");
    vFringe(ctx, "#241c3a");
    ctx.fillStyle = "#1c162c";
    ctx.fillRect(82, 140, 60, 13);
    ctx.beginPath();
    ctx.ellipse(112, 156, 9, 10, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#c8c8d8";
    ctx.lineWidth = 4;
    ctx.stroke();
  },
};

// ---------- staff characters (cleaner / receptionist) ----------
// Both are the player's redrawn sheet characters (2026-12-17),
// extracted as cutouts like the room characters: cleaner = green
// maid dress, ponytail, pink feather duster and spray bottle
// (charart-cleaner.webp); receptionist = red front-desk uniform
// with clipboard (charart-receptionist.webp). The vector builders
// below remain only as a loading fallback. Native facing audited
// from the redrawn art: cleaner = profile facing screen-right,
// ponytail trailing left, duster raised on the right (+1);
// receptionist = face/body turned screen-left, hair mass trailing
// right, clipboard on the left (-1). drawStaffCharacter mirrors a
// role whenever its screen-space facing differs from its native
// facing, exactly like customers.

export type StaffRole = "cleaner" | "receptionist";

const STAFF_ART: Record<StaffRole, string> = {
  cleaner: cleanerArt as string,
  receptionist: receptionistArt as string,
};
const STAFF_NATIVE_FACING: Record<StaffRole, 1 | -1> = {
  cleaner: 1,
  receptionist: -1,
};
const staffArtImages = new Map<StaffRole, HTMLImageElement>();
// Preload so staff never flash the old vector fallback.
for (const [role, src] of Object.entries(STAFF_ART)) {
  const img = new Image();
  img.src = src;
  staffArtImages.set(role as StaffRole, img);
}

const STAFF_BUILDERS: Record<StaffRole, (ctx: VCtx, frame: number) => void> = {
  // 清潔員 — teal/grey uniform, white apron, headscarf, feather duster
  // and spray bottle. Deliberately distinct from the maid-room customer
  // (black/white maid dress, ponytail, tea tray).
  cleaner: (ctx, f) => {
    const TEAL = "#2e7a7a";
    vHairBack(ctx, "#7a4a2a", "bob");
    vLegs(ctx, f, "#f8d8b8", "#3a4a4e", { sock: "#f6f0e6" });
    vDress(ctx, TEAL, "#256666", { lace: false, belt: "#d8e8e4" });
    // white apron with bib, waist ties and pocket
    vTrap(ctx, 112, 158, 216, 20, 34, vGrad(ctx, 78, 158, 148, 216, [[0, "#ffffff"], [0.55, "#f3ede0"], [1, "#d8d0bc"]]));
    ctx.fillStyle = "#ffffff";
    for (let x = 82; x <= 142; x += 11) vEllipse(ctx, x, 218, 5.6, 4.2, "#ffffff");
    ctx.strokeStyle = "#c9c2ae";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(98, 192, 28, 20);
    vEllipse(ctx, 112, 202, 5, 5, "#2e7a7a");
    vLine(ctx, 92, 160, 86, 146, "#f3ede0", 6);
    vLine(ctx, 132, 160, 138, 146, "#f3ede0", 6);
    // grey collar + teal bow
    vTrap(ctx, 112, 144, 160, 17, 11, "#8a949a");
    vBow(ctx, 112, 156, 10, TEAL);
    vArms(ctx, TEAL, "#f8d8b8", true);
    // spray bottle in the left hand
    ctx.fillStyle = "#4ed8c8";
    ctx.fillRect(48, 196, 24, 34);
    ctx.fillStyle = "#2e9a8a";
    ctx.fillRect(48, 196, 24, 8);
    ctx.fillStyle = "#f6f0e6";
    ctx.fillRect(52, 210, 16, 13);
    vEllipse(ctx, 60, 216, 4, 4, "#2e7a7a");
    ctx.fillStyle = "#3a4a4e";
    ctx.fillRect(55, 186, 10, 11);
    ctx.fillRect(55, 183, 20, 6);
    vEllipse(ctx, 60, 208, 9, 10, "#f8d8b8");
    // feather duster in the raised right hand
    vLine(ctx, 166, 122, 196, 66, "#8a5a34", 7);
    for (const [x, y, r, c] of [
      [198, 52, 17, "#f6c8d8"], [186, 66, 14, "#ffd8e8"],
      [208, 72, 14, "#f0a8c8"], [196, 84, 12, "#f6c8d8"],
    ] as const) {
      vEllipse(ctx, x, y, r * 0.72, r, vGrad(ctx, x - r, y - r, x + r, y + r, [[0, shade(c, 30)], [0.55, c], [1, shade(c, -30)]]) as unknown as string);
    }
    vEllipse(ctx, 171, 110, 9, 10, "#f8d8b8");
    vFace(ctx, "#2e7a6e");
    vFringe(ctx, "#7a4a2a");
    // teal headscarf with white dots and a side knot
    ctx.beginPath();
    ctx.ellipse(112, 64, 56, 36, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(150, 84, 112, 78);
    ctx.quadraticCurveTo(74, 84, 56, 64);
    ctx.fillStyle = vGrad(ctx, 58, 28, 168, 84, [[0, "#4ea8a8"], [0.55, TEAL], [1, "#1c4e4e"]]);
    ctx.fill();
    for (const [x, y] of [[82, 48], [106, 40], [132, 46], [94, 62], [122, 60], [146, 62]] as const)
      vEllipse(ctx, x, y, 3.4, 3.4, "rgba(255,255,255,0.85)");
    vBow(ctx, 164, 58, 11, TEAL);
    vEllipse(ctx, 88, 44, 20, 7, "rgba(255,255,255,0.30)");
  },
  // 接待員 — dark red/black front-desk uniform, gold name tag, ledger
  // under one arm and the big gold key raised in the other hand.
  // Distinct from the OL customer (navy blazer, grey skirt, glasses).
  receptionist: (ctx, f) => {
    const RED = "#8e1224";
    vHairBack(ctx, "#5e1a26", "long");
    vLegs(ctx, f, "#3a2e36", "#17141a", { heel: true });
    // pencil skirt
    vTrap(ctx, 112, 184, 232, 36, 31, vGrad(ctx, 76, 184, 150, 232, [[0, "#a81e34"], [0.55, RED], [1, "#4e0a16"]]));
    ctx.fillStyle = "#d4a94e";
    ctx.fillRect(80, 226, 64, 4);
    // blazer
    vTrap(ctx, 112, 146, 190, 34, 38, vGrad(ctx, 74, 146, 152, 192, [[0, "#b02a40"], [0.55, RED], [1, "#4e0a16"]]));
    vTrap(ctx, 112, 148, 182, 14, 6, "#f6f0e6");
    vLine(ctx, 97, 149, 109, 180, "#2b0e14", 6);
    vLine(ctx, 127, 149, 115, 180, "#2b0e14", 6);
    vBow(ctx, 112, 156, 8, "#2b0e14");
    for (let y = 168; y <= 184; y += 8) vEllipse(ctx, 112, y, 2.8, 2.8, "#e8c268");
    // gold name tag on her left chest
    ctx.fillStyle = "#e8c268";
    ctx.fillRect(124, 162, 22, 10);
    ctx.fillStyle = "#4e0a16";
    ctx.fillRect(127, 165, 16, 2.2);
    ctx.fillRect(127, 169, 10, 2.2);
    vArms(ctx, RED, "#f8d8b8", true);
    // ledger tucked under the left arm
    ctx.save();
    ctx.translate(56, 196);
    ctx.rotate(-0.14);
    ctx.fillStyle = "#2b2b44";
    ctx.fillRect(-19, -28, 38, 56);
    ctx.fillStyle = "#d4a94e";
    ctx.fillRect(-19, -28, 38, 6);
    ctx.fillStyle = "#f6f0e6";
    ctx.fillRect(-12, -14, 24, 30);
    ctx.fillStyle = "#8a8aa2";
    for (let y = -8; y <= 10; y += 6) ctx.fillRect(-8, y, 16, 2);
    ctx.restore();
    vEllipse(ctx, 60, 208, 9, 10, "#f8d8b8");
    // big gold key raised in the right hand
    ctx.beginPath();
    ctx.ellipse(178, 84, 13, 13, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#e8c268";
    ctx.lineWidth = 6;
    ctx.stroke();
    vLine(ctx, 178, 96, 178, 128, "#e8c268", 7);
    vLine(ctx, 178, 118, 192, 118, "#e8c268", 6);
    vLine(ctx, 178, 128, 190, 128, "#e8c268", 6);
    vEllipse(ctx, 171, 110, 9, 10, "#f8d8b8");
    vFace(ctx, "#8e2438");
    vFringe(ctx, "#5e1a26");
    // side bun with gold pin
    vEllipse(ctx, 162, 52, 19, 17, vGrad(ctx, 144, 36, 182, 70, [[0, "#8e2a3a"], [1, "#3e1018"]]) as unknown as string);
    vLine(ctx, 150, 44, 176, 60, "#e8c268", 3.6);
    vEllipse(ctx, 178, 62, 4.6, 4.6, "#c1273f");
    vEllipse(ctx, 156, 46, 8, 4, "rgba(255,255,255,0.30)");
  },
};

const staffSpriteCache = new Map<string, HTMLCanvasElement>();

function prerenderStaffSprite(role: StaffRole, frame: 0 | 1, flip: boolean): HTMLCanvasElement {
  const key = `${role}-${frame}-${flip ? 1 : 0}`;
  let canvas = staffSpriteCache.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 304;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      if (flip) {
        ctx.translate(224, 0);
        ctx.scale(-1, 1);
      }
      STAFF_BUILDERS[role](ctx, frame);
    }
    staffSpriteCache.set(key, canvas);
  }
  return canvas;
}

/**
 * Draw a staff character with feet at (cx, bottomY). `facing` is the
 * screen-space direction (+1 right, -1 left); the artwork is mirrored
 * whenever that differs from the role's native facing (cleaner +1,
 * receptionist -1 — see STAFF_NATIVE_FACING).
 */
export function drawStaffCharacter(
  ctx: CanvasRenderingContext2D,
  role: StaffRole,
  cx: number,
  bottomY: number,
  height: number,
  opts: { frame?: 0 | 1; facing?: 1 | -1 } = {},
) {
  const flip =
    opts.facing !== undefined && opts.facing !== STAFF_NATIVE_FACING[role];
  let img = staffArtImages.get(role);
  if (!img) {
    img = new Image();
    img.src = STAFF_ART[role];
    staffArtImages.set(role, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    const w = (img.naturalWidth / img.naturalHeight) * height;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (flip) {
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, bottomY - height, w, height);
    } else {
      ctx.drawImage(img, cx - w / 2, bottomY - height, w, height);
    }
    ctx.restore();
    return;
  }
  const sprite = prerenderStaffSprite(role, opts.frame ?? 0, flip);
  const w = (sprite.width / sprite.height) * height;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sprite, cx - w / 2, bottomY - height, w, height);
  ctx.restore();
}
