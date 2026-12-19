// 女王工房 — 2D pixel-art renderer (hi-res pass).
//
// The board keeps its original 400x264 logical coordinate system, so room
// coordinates, the 7x6 grid, saves and tap/unproject hit-testing are
// unchanged. The canvas backing store is 800x528 (RENDER_SCALE 2) and
// drawBoard scales the context by 2, so every sprite pixel, wall stripe
// and label glyph lands on twice as many real pixels. Sprites were
// redrawn at double resolution with added detail (not block-scaled):
// furniture 32 wide, glyphs 16x16, queen 32x36. Customers and staff
// are the glossy characters from characters.ts, drawn 52px tall.
// Display size is identical; nearest-neighbour keeps it crisp.

import {
GRID_H,
GRID_W,
ROOM_DEFS,
isMergedRoom,
isReceptionTile,
isUnlocked,
roomArea,
roomCapacity,
roomContainsTile,
roomH,
roomSizeLabel,
roomSizeTier,
roomTiles,
roomW,
type GameState,
type Room,
type RoomLevel,
type RoomSizeTier,
type RoomType,
} from "./gameData";
import { EQUIP_ART_SRC, PROP_ART_SRC, roomArtSrc } from "./art";
import { drawCharacter, drawStaffCharacter, drawUniformCharacter } from "./characters";
import type { UniformLook } from "./charArt";

/** Wall posters: a rotating mix of equipment illustrations. */
const POSTER_ART: string[] = [
  "heel-wall", "latex-wardrobe", "throne", "curtain",
  "bunny-ears", "robot-maid", "champagne", "saddle-rack",
  "miko-outfit", "riding-boots", "mirror-zone", "corset-rack",
].map((id) => EQUIP_ART_SRC[id] ?? "");
const artCache = new Map<string, HTMLImageElement>();
function loadArt(src: string): HTMLImageElement | null {
  let img = artCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    artCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** Room illustration for the room's size tier — each tier has its
 *  own distinct design, so a merged room never shows the 1x1 art. */
function roomArt(type: RoomType, tier: RoomSizeTier): HTMLImageElement | null {
  return loadArt(roomArtSrc(type, tier));
}

/** Logical board size — the coordinate system game logic and taps use. */
export const CANVAS_W = 400;
export const CANVAS_H = 264;
/** Backing-store multiplier: canvas pixels per logical pixel. */
export const RENDER_SCALE = 2;
export const BACKING_W = CANVAS_W * RENDER_SCALE; // 800
export const BACKING_H = CANVAS_H * RENDER_SCALE; // 528
const TILE_W = 56;
const TILE_H = 28;
const OX = 200;
const OY = 62;

export function project(x: number, y: number): [number, number] {
  return [OX + (x - y) * (TILE_W / 2), OY + (x + y) * (TILE_H / 2)];
}

/** Inverse projection: logical canvas pixel -> fractional grid coords. */
export function unproject(sx: number, sy: number): [number, number] {
  const a = (sx - OX) / (TILE_W / 2);
  const b = (sy - OY) / (TILE_H / 2);
  return [(a + b) / 2, (b - a) / 2];
}

export interface CustomerView {
  id: string;
  pref: RoomType;
  /** Room the guest is heading to / inside (occupancy counting). */
  roomId?: string | null;
  /** Arrival school-uniform look, worn everywhere except inside the
   *  room — and on the way out too, unless she loved the room enough
   *  to keep the room outfit on (wearsRoomOutfit). */
  uniform: UniformLook;
  /** She loved the room (satisfaction >= 85): she leaves still
   *  wearing the room outfit instead of changing back to uniform. */
  wearsRoomOutfit?: boolean;
  x: number;
  y: number;
  state:
    | "toReception"
    | "checkin"
    | "toRoom"
    | "inRoom"
    | "toWait"
    | "waiting"
    | "toExit"
    | "leaving";
  hair: number;
  cloth: number;
  happy: boolean | null;
  moving: boolean;
  /** What the guest is doing inside the room (state "inRoom" only);
   *  shown as a label pill on the map once zoomed in. */
  activity?: string;
  /** Screen-space direction of travel: +1 right, -1 left. */
  facing: 1 | -1;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
}

/** Map label density: compact (default, minimal occlusion),
 *  detail (every room labelled), hidden (no text labels). */
export type LabelMode = "compact" | "detail" | "hidden";

export interface BoardView {
  game: GameState;
  customers: CustomerView[];
  buildType: RoomType | null;
  selectedRoomId: string | null;
  /** Move mode: rooms get a gold outline; the picked-up room's valid
   *  destination tiles glow green like build mode. */
  moveMode: boolean;
  moveRoomId: string | null;
  /** Keyboard cursor tile in move mode. */
  moveCursor: { x: number; y: number } | null;
  tick: number;
  popups: Popup[];
  cleanerPos: [number, number] | null;
  /** Screen-space facing: +1 walking right, -1 walking left. */
  cleanerFacing: 1 | -1;
  receptionistPos: [number, number] | null;
  receptionistFacing: 1 | -1;
  /** Map camera: screenLogical = world * scale + (tx, ty), scale 1-3.
   *  Applied as the canvas transform so the full 800x528 backing
   *  store renders the zoomed view (characters stay sharp). */
  camera?: { scale: number; tx: number; ty: number };
  /** Label density toggle （簡潔/詳細/隱藏）, default compact. */
  labelMode?: LabelMode;
  /** Canvas CSS width / CANVAS_W, so label pills can target a
   *  constant on-screen size at any zoom and display width. */
  uiScale?: number;
}

/**
 * Screen-constant label pill. `unit` converts CSS pixels to world
 * (logical canvas) units: unit = 1 / (cameraScale * uiScale), so a
 * pill drawn `fontPx * unit` tall reads at ~fontPx CSS px whether
 * the map is at 1x or pinched to 3x — labels never balloon into
 * banners that cover the shop when zoomed in.
 */
interface PillRect {
  x: number;
  y: number;
  w: number;
  h: number;
  font: number;
  unit: number;
}

function pillRect(
  ctx: CanvasRenderingContext2D,
  unit: number,
  anchorX: number,
  topY: number,
  text: string,
  fontPx: number,
  align: "center" | "left" | "right" = "center",
): PillRect {
  const font = fontPx * unit;
  ctx.font = `bold ${font}px sans-serif`;
  const w = ctx.measureText(text).width + 12 * unit;
  const h = (fontPx + 6) * unit;
  const x = align === "left" ? anchorX : align === "right" ? anchorX - w : anchorX - w / 2;
  return { x, y: topY, w, h, font, unit };
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  rect: PillRect,
  text: string,
  fg: string,
  border: string,
) {
  const { x, y, w, h, font, unit } = rect;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(13,13,26,0.80)";
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = Math.max(0.35, unit);
  ctx.stroke();
  ctx.font = `bold ${font}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = fg;
  ctx.fillText(text, x + w / 2, y + h / 2 + font * 0.04);
  ctx.textBaseline = "alphabetic";
}

// ---------- pixel sprites (bitmap rows + palette, double resolution) ----------

export type Palette = Record<string, string>;

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp255(((n >> 16) & 255) + amt);
  const g = clamp255(((n >> 8) & 255) + amt);
  const b = clamp255((n & 255) + amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** 明日香女王大人: 32x36 (was 16x18). Crown, orange hair with shine,
 *  blue sparkle eyes, choker with gems, corset lacing, stockings, heels. */
export const QUEEN_SPRITE: string[] = [
  "........GG....GGGG....GG........",
  "........GGG..GGGGGG..GGG........",
  ".........GGGGGGGGGGGGGG.........",
  "..........GGRGGGGGGRGG..........",
  ".......OOOOOOOOOOOOOOOOOO.......",
  "......OOOooOOOOOOOOOOOOOOO......",
  ".....OOOOOOOOOOOOOOOOOOOOOO.....",
  ".....OOOOOooOOOOOOOOooOOOOO.....",
  ".....OOOOSSSSSSSSSSSSSSOOOO.....",
  ".....OOOSSSSSSSSSSSSSSSSOOO.....",
  ".....OOOSSSSSSSSSSSSSSSSOOO.....",
  ".....OOOSSSBBBSSSSBBBSSSOOO.....",
  ".....OOOSSSBWBSSSSBWBSSSOOO.....",
  ".....OOOSSSSSSSSSSSSSSSSOOO.....",
  ".....OOObbSSSSSSSSSSSSbbOOO.....",
  ".....OOOSSSSSSSMMSSSSSSSOOO.....",
  "......OOOSSSSSSSSSSSSSSOOO......",
  ".......OOOKKKKKKKKKKKKOOO.......",
  "........OOOKGKKKKKKKGKOOO.......",
  ".........RRRRRRRRRRRRRR.........",
  ".......SRRRRKKKKKKKKRRRRS.......",
  "......SSRRRRKGKKKKGKRRRRSS......",
  "......SSRRRRKKGGGGKKRRRRSS......",
  ".......RRRRRKGKKKKGKRRRRR.......",
  ".......RRRRRRRRGGRRRRRRRR.......",
  "......RRRRRRRRRRRRRRRRRRRR......",
  ".....RRRRRRRRRRRRRRRRRRRRRR.....",
  ".....RRRrrRRRRRRRRRRRRrrRRR.....",
  ".......KKKKKK......KKKKKK.......",
  ".......KKKkKK......KKKkKK.......",
  ".......KKKKKK......KKKKKK.......",
  ".......KKKKKK......KKKKKK.......",
  ".......KKKKKK......KKKKKK.......",
  "......RRRRRRR......RRRRRRR......",
  "......RRRRRR........RRRRRR......",
  ".....RRRRR............RRRRR.....",
];
export const QUEEN_PALETTE: Palette = {
  G: "#e8c268",
  O: "#d95f26",
  o: "#f08a44",
  S: "#f6d3ae",
  B: "#2e5aa8",
  W: "#ffffff",
  b: "#e89aa8",
  M: "#b04a5a",
  K: "#1c1a20",
  k: "#4a4458",
  R: "#a31630",
  r: "#6e0e20",
};

/** Room furniture: 32 wide (was 16), 24-26 tall, redrawn with detail. */
const FURNITURE_BASE: Partial<Record<RoomType, { rows: string[]; palette: Palette }>> = {
  stocking: {
    // gold rack, lace-top black stockings hanging, red stiletto pumps
    rows: [
      "..GGGGGGGGGGGGGGGGGGGGGGGGGGGG..",
      "..G..........................G..",
      "..G...LKLKLKL......LKLKLKL...G..",
      "..G...LLLLLLL......LLLLLLL...G..",
      "..G...KkKKKKK......KkKKKKK...G..",
      "..G...KkKKKKK......KkKKKKK...G..",
      "..G...KkKKKKK......KkKKKKK...G..",
      "..G...KkKKKKK......KkKKKKK...G..",
      "..G...KkKKKK.......KkKKKK....G..",
      "..G...KkKKKK.......KkKKKK....G..",
      "..G...KkKKKK.......KkKKKK....G..",
      "..G...KkKKKK.......KkKKKK....G..",
      "..G...KkKKKK.......KkKKKK....G..",
      "..G...KKKKKKKK.....KKKKKKKK..G..",
      "..GGGGGGGGGGGGGGGGGGGGGGGGGGGG..",
      ".........RRRR..........RRRR.....",
      "........RRRRRR........RRRRRR....",
      ".......RR..RR........RR..RR.....",
      "......RRRRRRR.......RRRRRRR.....",
      ".....RWRRRRR.......RWRRRRR......",
      "....RRRR...R......RRRR...R......",
      "....RR.....R......RR.....R......",
      "....RRR....R......RRR....R......",
      "..GGGGGGGGGGGGGGGGGGGGGGGGGGGG..",
    ],
    palette: { G: "#e8c268", K: "#241f2b", k: "#554a66", L: "#c1273f", R: "#e03a52", W: "#ffb3c0" },
  },
  latex: {
    // zentai mannequin: hood, shine streaks, seams, gold zip band, stand
    rows: [
      ".............KKKKKK.............",
      "............KPWPPPPK............",
      "............KPWPPPPK............",
      "............KPWPPPPK............",
      "............KPPPPPPK............",
      "............KPPPPPPK............",
      "..........KPPPPPPPPPPK..........",
      "........KPWPPPPPPPPPPPPK........",
      "........KPDPPPPPPPPPPDPK........",
      "........KPDPPPPPPPPPPDPK........",
      "........KPDPPPPPPPPPPDPK........",
      ".........KDPPPZZZZPPPDK.........",
      ".........KDPPPPPPPPPPDK.........",
      ".........KDPPPPPPPPPPDK.........",
      ".........KPPPPPPPPPPPPK.........",
      "..........KPPPK..KPPPK..........",
      "..........KPPPK..KPPPK..........",
      "..........KWPPK..KWPPK..........",
      "..........KWPPK..KWPPK..........",
      "..........KPPPK..KPPPK..........",
      "..........KPPPK..KPPPK..........",
      "..........KPPPK..KPPPK..........",
      "..........KPPPK..KPPPK..........",
      ".........KKKKKK.KKKKKK..........",
      "...........GGGGGGGGGG...........",
      "..........GGGGGGGGGGGG..........",
    ],
    palette: { K: "#17141a", P: "#6a3fa0", D: "#4a2a78", W: "#d9c8ff", Z: "#e8c268", G: "#3a3344" },
  },
  vip: {
    // queen throne: crown crest, tufted velvet, medallion, armrests
    rows: [
      ".....GGGG.....GGGG.....GGGG.....",
      ".....GGGGG....GGGGG....GGGGG....",
      "......GGGGRGGGGGGGGGGRGGGG......",
      ".......GGGGGGGGGGGGGGGGGG.......",
      ".....GGGGGGGGGGGGGGGGGGGGGG.....",
      "....GRRRRRRRRRRRRRRRRRRRRRRG....",
      "....GRRRRGRRRRRGRRRRRGRRRRRG....",
      "....GRRRRRRRRRRRRRRRRRRRRRRG....",
      "....GRRRRRRRRRGGGGRRRRRRRRRG....",
      "....GRRRRrRRRRGGGGRRRrRRRRRG....",
      "....GRRRRRRRRRRRRRRRRRRRRRRG....",
      "....GRRRRRRRRRRRRRRRRRRRRRRG....",
      "....GRRRRGRRRRRGRRRRRGRRRRRG....",
      "....GRRRRRRRRRRRRRRRRRRRRRRG....",
      "...GGGGGGGGGGGGGGGGGGGGGGGGGG...",
      "...GGGRRRrrrrrrrrrrrrrrRRRGGG...",
      "...GGGRRRRRRRRRRRRRRRRRRRRGGG...",
      "...GGGRRRRRRRRRRRRRRRRRRRRGGG...",
      "...GGGGGGGGGGGGGGGGGGGGGGGGGG...",
      "......RRRRRRRRRRRRRRRRRRRR......",
      ".....RRRRRRRRRRRRRRRRRRRRRR.....",
      "....GGGGGGGGGGGGGGGGGGGGGGGG....",
      "....GGG..................GGG....",
      "...GGGGG................GGGGG...",
    ],
    palette: { G: "#e8c268", R: "#8e1224", r: "#5e0c18" },
  },
};

/** Preference / build-card glyphs: 16x16 (was 8x8). */
const GLYPHS_BASE: Partial<Record<RoomType, { rows: string[]; palette: Palette }>> = {
  stocking: {
    rows: [
      "................",
      "....RRRRRR......",
      "....RLRLLR......",
      "....KKKKKK......",
      "....KkKKKK......",
      "....KkKKKK......",
      "....KkKKKK......",
      ".....KkKKK......",
      ".....KkKKK......",
      ".....KKKK.......",
      ".....KKKKK......",
      "....RRRRRRR.....",
      "...RRRRRRRR.....",
      "...RRR...R......",
      "...RR....R......",
      "..RRR....RR.....",
    ],
    palette: { R: "#c1273f", L: "#e88aa0", K: "#241f2b", k: "#554a66" },
  },
  latex: {
    rows: [
      "......KKKK......",
      ".....KPPPPK.....",
      ".....KPWPPK.....",
      ".....KPPPPK.....",
      "....KKPPPPKK....",
      "...KPPPPPPPPK...",
      "...KPWPPPPPPK...",
      "...KPPPPPPPPK...",
      "...KPPPPPPPPK...",
      "....KPPPPPPK....",
      "....KPPPPPPK....",
      "....KPP..PPK....",
      "....KPP..PPK....",
      "....KPP..PPK....",
      "...KKP....PKK...",
      "................",
    ],
    palette: { K: "#17141a", P: "#6a3fa0", W: "#d9c8ff" },
  },
  vip: {
    rows: [
      ".GG...GGGG...GG.",
      ".GGG.GGGGGG.GGG.",
      "..GGGGGGGGGGGG..",
      "..GGRGGGGGGRGG..",
      ".GGGGGGGGGGGGGG.",
      ".GRRRRRRRRRRRRG.",
      ".GRRGRRRRRRGRRG.",
      ".GRRRRRRRRRRRRG.",
      ".GRRRRRGGRRRRRG.",
      ".GRRRRRRRRRRRRG.",
      "..GGGGGGGGGGGG..",
      "...GRRRRRRRRG...",
      "...GRRRRRRRRG...",
      "..GGGGGGGGGGGG..",
      "................",
      "................",
    ],
    palette: { G: "#d4a94e", R: "#c1273f" },
  },
};

/** Preference glyphs for the added room types (16x16). */
const NEW_GLYPHS: Partial<Record<RoomType, { rows: string[]; palette: Palette }>> = {
  standard: {
    rows: [
      "................",
      "..WWWW..........",
      "..WWWWWWWWWWWW..",
      "..WCCCCCCCCCCCW.",
      "..WCCCCCCCCCCCW.",
      "..WWWWWWWWWWWW..",
      "..G..........G..",
      "..G..........G..",
      "................",
      "....YYYYYY......",
      "...Y......Y.....",
      "...Y..LL..Y.....",
      "....YYYYYY......",
      ".....Y..Y.......",
      "................",
      "................",
    ],
    palette: { W: "#f3e9dc", C: "#c1273f", G: "#8e6a3a", Y: "#e8c268", L: "#ffb84e" },
  },
  corset: {
    rows: [
      "................",
      "....PP....PP....",
      "...P..P..P..P...",
      "...PPPPPPPPPP...",
      "....K.KKKK.K....",
      "....KKKKKKKK....",
      ".....K.KK.K.....",
      "......KKKK......",
      ".....K.KK.K.....",
      "....KKKKKKKK....",
      "....K.KKKK.K....",
      "...PPPPPPPPPP...",
      "...P..P..P..P...",
      "....PP....PP....",
      "................",
      "................",
    ],
    palette: { P: "#f0a8c8", K: "#241f2b" },
  },
  leather: {
    rows: [
      "................",
      ".....KKKKKK.....",
      "....K......K....",
      "...KK.KKKK.KK...",
      "...K.K.KK.K.K...",
      "...K.K.KK.K.K...",
      "...KK.KKKK.KK...",
      "....K.KKKK.K....",
      "....K.KKKK.K....",
      "....KKKKKKKK....",
      ".....GGGGGG.....",
      ".....K....K.....",
      "................",
      "...BBBB..BBBB...",
      "...BBBB..BBBB...",
      "................",
    ],
    palette: { K: "#2a2018", G: "#c98a4e", B: "#4a3628" },
  },
  maid: {
    rows: [
      "................",
      ".....WWWWWW.....",
      "....WWWWWWWW....",
      "...KKWWWWWWKK...",
      "...KKKKKKKKKK...",
      "....KWWWWWWK....",
      "....KWWWWWWK....",
      "...KKWWWWWWKK...",
      "..KKKWWWWWWKKK..",
      "..KKKKKKKKKKKK..",
      ".KWWKWWWWWWKWWK.",
      ".KKKKKKKKKKKKKK.",
      "................",
      ".....TTTTTT.....",
      "....T.T..T.T....",
      "................",
    ],
    palette: { W: "#f3e9dc", K: "#26202a", T: "#e8c268" },
  },
  bunny: {
    rows: [
      "...PP......PP...",
      "..P..P....P..P..",
      "..P..P....P..P..",
      "..P..P....P..P..",
      "...PP......PP...",
      "....PPPPPPPP....",
      "...KKKKKKKKKK...",
      "..KKKKKKKKKKKK..",
      "..K.KKKKKKKK.K..",
      "..K.KKRRRRKK.K..",
      "...KKKKKKKKKK...",
      "....KKKKKKKK....",
      ".....WWWWWW.....",
      "................",
      "................",
      "................",
    ],
    palette: { P: "#ff8ab8", K: "#26202a", R: "#c1273f", W: "#f3e9dc" },
  },
  robot: {
    rows: [
      ".......CC.......",
      "......CCCC......",
      "....WWWWWWWW....",
      "...WWWWWWWWWW...",
      "...WKKKKKKKKW...",
      "...WKCCKKCCKW...",
      "...WKKKKKKKKW...",
      "....WWWWWWWW....",
      "...CCCCCCCCCC...",
      "..W.C.WWWW.C.W..",
      "..W.C.W..W.C.W..",
      ".....WWWWWW.....",
      ".....WW..WW.....",
      ".....WW..WW.....",
      "....CCC..CCC....",
      "................",
    ],
    palette: { C: "#4ed8e8", W: "#e8eef2", K: "#1c2a34" },
  },
  office: {
    rows: [
      "................",
      "....KKKKKKKK....",
      "...KWWWWWWWWK...",
      "...KWKKKKKKWK...",
      "...KWKRRRRKWK...",
      "...KWKKKKKKWK...",
      "...KWWWWWWWWK...",
      "....KKKKKKKK....",
      "...KKKKKKKKKK...",
      "..K.KKKKKKKK.K..",
      "..K.KKGGGGKK.K..",
      "....KKKKKKKK....",
      "....KKK..KKK....",
      "................",
      "................",
      "................",
    ],
    palette: { K: "#2e3644", W: "#f3e9dc", R: "#c1273f", G: "#8ab8d8" },
  },
  miko: {
    rows: [
      ".RRRRRRRRRRRRRR.",
      ".RRRRRRRRRRRRRR.",
      "..R..........R..",
      "..R..WWWWWW..R..",
      "..R..WRRRRW..R..",
      "..R..WRRRRW..R..",
      "..R..WWWWWW..R..",
      "..R...WWWW...R..",
      "..R...WRRW...R..",
      "..R...WRRW...R..",
      "..R...WRRW...R..",
      "..R..WWRRWW..R..",
      "..R..WRRRRW..R..",
      ".RRR.WRRRRW.RRR.",
      "................",
      "................",
    ],
    palette: { R: "#c1273f", W: "#f3e9dc" },
  },
  equestrian: {
    rows: [
      "................",
      "....BBBBBBBB....",
      "...BB......BB...",
      "..BB........BB..",
      "..BB........BB..",
      "..BB........BB..",
      "..BB........BB..",
      "...BB......BB...",
      "....BB....BB....",
      ".....BBBBBB.....",
      "..G..G....G..G..",
      "................",
      "...KKK....KKK...",
      "...KKK....KKK...",
      "...KKK....KKK...",
      "................",
    ],
    palette: { B: "#8a5a34", G: "#e8c268", K: "#26202a" },
  },
  vacuum: {
    rows: [
      "................",
      "..KKKKKKKKKKKK..",
      "..KPPPPPPPPPPK..",
      "..KPWWPPPPPPPK..",
      "..KPPPPPPPPPPK..",
      "..KKKKKKKKKKKK..",
      "..G..........G..",
      "..G....GG....G..",
      ".......G..G.....",
      "......GGGG......",
      ".....G....G.....",
      ".....G.GG.G.....",
      "......GGGG......",
      "................",
      "................",
      "................",
    ],
    palette: { K: "#26202a", P: "#6a3fa0", W: "#d9c8ff", G: "#8a8ac0" },
  },
};

/** Preference / build-card glyphs for all 13 room types. */
export const GLYPHS = { ...GLYPHS_BASE, ...NEW_GLYPHS } as Record<
  RoomType,
  { rows: string[]; palette: Palette }
>;

/** Board/preview furniture: hand-drawn sprites for the original types
 *  types; the added types reuse their glyph motif at double width,
 *  while their standing board prop is the detailed illustration. */
export const FURNITURE = Object.fromEntries(
  (Object.keys(GLYPHS) as RoomType[]).map((type) => [
    type,
    FURNITURE_BASE[type] ?? {
      rows: GLYPHS[type].rows.map((row) =>
        row.split("").map((ch) => ch + ch).join(""),
      ),
      palette: GLYPHS[type].palette,
    },
  ]),
) as Record<RoomType, { rows: string[]; palette: Palette }> ;

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  palette: Palette,
  cx: number,
  bottomY: number,
  scale: number,
  flip = false,
  outline = false,
) {
  if (outline) {
    const sil: Palette = {};
    for (const k of Object.keys(palette)) sil[k] = "#141017";
    for (const [dx, dy] of [[-scale, 0], [scale, 0], [0, -scale], [0, scale]] as const) {
      drawBitmap(ctx, rows, sil, cx + dx, bottomY + dy, scale, flip, false);
    }
  }
  const w = Math.max(...rows.map((r) => r.length));
  const x0 = cx - (w * scale) / 2;
  const y0 = bottomY - rows.length * scale;
  for (let ry = 0; ry < rows.length; ry++) {
    const row = rows[ry] ?? "";
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx] ?? ".";
      const color = palette[ch];
      if (!color) continue;
      const px = flip ? x0 + (w - 1 - rx) * scale : x0 + rx * scale;
      ctx.fillStyle = color;
      // +0.02 overlap avoids hairline seams between adjacent pixels
      ctx.fillRect(px, y0 + ry * scale, scale + 0.02, scale + 0.02);
    }
  }
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function line(
  ctx: CanvasRenderingContext2D,
  x0: number, y0: number, x1: number, y1: number,
  stroke: string, width = 0.5,
) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function hash(x: number, y: number, i: number): number {
  let h = (x * 374761393 + y * 668265263 + i * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  return Math.abs(h);
}

/** Stepped pixel shadow under a character. */
function shadow(ctx: CanvasRenderingContext2D, sx: number, sy: number) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(sx - 8, sy - 1.5, 16, 2);
  ctx.fillRect(sx - 6, sy + 0.5, 12, 1.5);
  ctx.fillRect(sx - 4, sy - 2.5, 8, 1);
}

type Pt2 = [number, number];
const lerp2 = (a: Pt2, b: Pt2, t: number): Pt2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** Layered pixel glow halo (concentric translucent squares). */
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string) {
  for (const [rr, a] of [[r, 0.07], [r * 0.66, 0.12], [r * 0.4, 0.18]] as const) {
    ctx.fillStyle = `rgba(${rgb},${a})`;
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}

function sparklePx(ctx: CanvasRenderingContext2D, x: number, y: number, c: string, s = 1) {
  ctx.fillStyle = c;
  ctx.fillRect(x - 0.5 * s, y - 0.5 * s, s, s);
  ctx.fillRect(x - 0.25 * s, y - 2 * s, 0.5 * s, 4 * s);
  ctx.fillRect(x - 2 * s, y - 0.25 * s, 4 * s, 0.5 * s);
}

/** Draw an image mapped onto a wall quad (origin + u/v basis), centre-cropped
 *  to skip the ornate frame baked into the source art. */
function drawQuadImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  origin: Pt2,
  u: Pt2,
  v: Pt2,
) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.transform(u[0], u[1], v[0], v[1], origin[0], origin[1]);
  const sw = img.naturalWidth * 0.72;
  const sh = img.naturalHeight * 0.76;
  ctx.drawImage(
    img,
    (img.naturalWidth - sw) / 2,
    (img.naturalHeight - sh) / 2,
    sw,
    sh,
    0,
    0,
    1,
    1,
  );
  ctx.restore();
  ctx.imageSmoothingEnabled = false;
}

/** One richly detailed perimeter wall segment: damask wallpaper with
 *  pinstripes, paneled wainscoting, chair rail, crown molding with dentils,
 *  an optional framed poster (affine-mapped art) and a glowing sconce. */
function drawWallSegment(
  ctx: CanvasRenderingContext2D,
  a: Pt2,
  b: Pt2,
  h: number,
  base: string,
  dark: string,
  seed: number,
  posterSrc: string | null,
  withSconce: boolean,
) {
  const at = (t: number, up: number): Pt2 => {
    const p = lerp2(a, b, t);
    return [p[0], p[1] - up];
  };
  poly(ctx, [a, b, at(1, h), at(0, h)], base);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(b[0], b[1] - h);
  ctx.lineTo(a[0], a[1] - h);
  ctx.closePath();
  ctx.clip();
  // vertical sheen: lit near the top, shaded at the skirting
  poly(ctx, [at(0, h), at(1, h), at(1, h - 14), at(0, h - 14)], "rgba(255,240,215,0.07)");
  poly(ctx, [at(0, 12), at(1, 12), b, a], "rgba(0,0,8,0.22)");
  // pinstripes
  for (let s = 1; s < 14; s++) {
    const t = s / 14;
    const p0 = at(t, 15);
    const p1 = at(t, h - 3);
    line(ctx, p0[0], p0[1], p1[0], p1[1], s % 2 ? "rgba(255,235,200,0.07)" : "rgba(0,0,10,0.16)");
  }
  // damask diamond motifs in staggered rows
  for (let row = 0; row < 3; row++) {
    const up = 20 + row * 8;
    for (let i = 0; i < 5; i++) {
      const t = (i + (row % 2 ? 0.75 : 0.25)) / 5;
      const p = at(t, up);
      diamond(ctx, p[0], p[1], 3.4, 4.6);
      ctx.fillStyle = "rgba(232,194,104,0.20)";
      ctx.fill();
      ctx.fillStyle = "rgba(255,240,215,0.35)";
      ctx.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8);
    }
  }
  // wainscoting: darker band, inset panels, chair rail, skirting
  poly(ctx, [a, b, at(1, 15), at(0, 15)], dark);
  for (let i = 0; i < 3; i++) {
    const t0 = 0.06 + i * 0.32;
    const t1 = t0 + 0.26;
    poly(ctx, [at(t0, 3.5), at(t1, 3.5), at(t1, 12), at(t0, 12)], "rgba(255,235,200,0.05)");
    const c0 = at(t0, 12);
    const c1 = at(t1, 12);
    const c2 = at(t1, 3.5);
    const c3 = at(t0, 3.5);
    line(ctx, c0[0], c0[1], c1[0], c1[1], "rgba(232,194,104,0.30)");
    line(ctx, c3[0], c3[1], c2[0], c2[1], "rgba(0,0,0,0.40)");
    line(ctx, c0[0], c0[1], c3[0], c3[1], "rgba(0,0,0,0.35)");
    line(ctx, c1[0], c1[1], c2[0], c2[1], "rgba(255,235,200,0.14)");
  }
  const rail0 = at(0, 15);
  const rail1 = at(1, 15);
  line(ctx, rail0[0], rail0[1], rail1[0], rail1[1], "#8e6a4a", 1.6);
  line(ctx, rail0[0], rail0[1] - 1, rail1[0], rail1[1] - 1, "#e8c268", 0.5);
  line(ctx, a[0], a[1] - 2, b[0], b[1] - 2, "rgba(0,0,0,0.55)", 1.6);
  // crown molding + dentils
  const top0 = at(0, h);
  const top1 = at(1, h);
  line(ctx, top0[0], top0[1], top1[0], top1[1], "#8e6a4a", 2.2);
  line(ctx, top0[0], top0[1] - 1.4, top1[0], top1[1] - 1.4, "#e8c268", 0.6);
  line(ctx, top0[0], top0[1] + 3, top1[0], top1[1] + 3, "rgba(232,194,104,0.45)", 0.6);
  for (let i = 0; i < 9; i++) {
    const p = at((i + 0.5) / 9, h - 5.2);
    ctx.fillStyle = "rgba(232,194,104,0.35)";
    ctx.fillRect(p[0] - 0.8, p[1], 1.6, 1.8);
  }
  ctx.restore();

  // framed poster, perspective-mapped onto the wall plane
  if (posterSrc) {
    const img = loadArt(posterSrc);
    const t0 = 0.2;
    const t1 = 0.8;
    const upTop = h - 7;
    const upBot = 18.5;
    const o = at(t0, upTop);
    const uEnd = at(t1, upTop);
    const vEnd = at(t0, upBot);
    poly(
      ctx,
      [at(t0 - 0.035, upTop + 1.2), at(t1 + 0.035, upTop + 1.2), at(t1 + 0.035, upBot - 1.2), at(t0 - 0.035, upBot - 1.2)],
      "#171014",
    );
    poly(ctx, [at(t0 - 0.02, upTop + 0.6), at(t1 + 0.02, upTop + 0.6), at(t1 + 0.02, upBot - 0.6), at(t0 - 0.02, upBot - 0.6)], "#d4a94e");
    if (img) {
      drawQuadImage(ctx, img, o, [uEnd[0] - o[0], uEnd[1] - o[1]], [vEnd[0] - o[0], vEnd[1] - o[1]]);
    } else {
      poly(ctx, [o, uEnd, at(t1, upBot), vEnd], "#23233a");
    }
    // corner brackets + glass sheen
    ctx.fillStyle = "#ffe9a8";
    for (const p of [at(t0, upTop), at(t1, upTop), at(t0, upBot), at(t1, upBot)]) {
      ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2);
    }
    poly(ctx, [at(t0 + 0.06, upTop), at(t0 + 0.3, upTop), at(t0 + 0.14, upBot), at(t0, upBot)], "rgba(255,255,255,0.10)");
  }

  // sconce with layered glow and a little flame
  if (withSconce) {
    const p = at(0.5, h - 13);
    glow(ctx, p[0], p[1] - 2, 11, "232,194,104");
    ctx.fillStyle = "#3a2a20";
    ctx.fillRect(p[0] - 0.6, p[1] + 1, 1.2, 4);
    ctx.fillStyle = "#e8c268";
    ctx.fillRect(p[0] - 2.4, p[1] + 0.6, 4.8, 1.4);
    ctx.fillRect(p[0] - 1.6, p[1] - 3.4, 3.2, 4);
    ctx.fillStyle = "#fff3d0";
    ctx.fillRect(p[0] - 0.9, p[1] - 2.8, 1.8, 2.6);
    ctx.fillStyle = "#ffb84e";
    ctx.fillRect(p[0] - 0.5, p[1] - 4.6, 1, 1.8);
    void seed;
  }
}

/** Fluted pillar with capital, gold bands and a ruby stud. */
function drawPillar(ctx: CanvasRenderingContext2D, base: Pt2, h: number) {
  const [x, y] = base;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x - 5, y - 1, 10, 2);
  ctx.fillStyle = "#2b2b44";
  ctx.fillRect(x - 3.4, y - h, 6.8, h);
  ctx.fillStyle = "#4a4a72";
  ctx.fillRect(x - 3.4, y - h, 2, h);
  ctx.fillStyle = "#1d1d30";
  ctx.fillRect(x + 1.6, y - h, 1.8, h);
  for (const dx of [-1.2, 0.4]) {
    ctx.fillStyle = "rgba(0,0,10,0.35)";
    ctx.fillRect(x + dx, y - h + 5, 0.7, h - 10);
  }
  ctx.fillStyle = "#e8c268";
  ctx.fillRect(x - 4.4, y - h - 3, 8.8, 3);
  ctx.fillRect(x - 4.4, y - 4.5, 8.8, 2.4);
  ctx.fillStyle = "#8e6a4a";
  ctx.fillRect(x - 4.4, y - h - 4.4, 8.8, 1.4);
  ctx.fillStyle = "#c1273f";
  ctx.fillRect(x - 1.4, y - h + 6, 2.8, 2.8);
  ctx.fillStyle = "#ff8a96";
  ctx.fillRect(x - 0.9, y - h + 6.5, 1, 1);
  sparklePx(ctx, x, y - h - 7, "#ffe9a8", 1.1);
}

/** Detailed floor tile: 4x4 sub-diamonds of bevelled slate stone / dark
 *  wood, grout lines, veins, gold flecks, inlay border and a gloss streak.
 *  Empty buildable tiles keep a clear centre medallion so they read as
 *  buildable; locked tiles are muted covered floorboards. */
function drawFloorTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  kind: "open" | "locked" | "room",
  roomFloor: string | null,
) {
  const [cx, cy] = project(gx + 0.5, gy + 0.5);
  const palettes: Record<typeof kind, string[]> = {
    open: ["#4a4a70", "#404062", "#52527a", "#3a3a5c"],
    locked: ["#35324c", "#2e2b42", "#3b3752", "#2a2740"],
    room: roomFloor
      ? [shade(roomFloor, 14), shade(roomFloor, 2), shade(roomFloor, 22), shade(roomFloor, -8)]
      : ["#4a4a70", "#404062", "#52527a", "#3a3a5c"],
  };
  const pal = palettes[kind];
  ctx.save();
  diamond(ctx, cx, cy, TILE_W, TILE_H);
  ctx.clip();
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const u = (i + 0.5) / 4 - 0.5;
      const v = (j + 0.5) / 4 - 0.5;
      const sx = cx + (u - v) * TILE_W;
      const sy = cy + (u + v) * TILE_H;
      const pick = pal[(i + j) % 2 === 0 ? hash(gx, gy, i * 4 + j) % 2 : 2 + (hash(gy, gx, i * 4 + j) % 2)] ?? pal[0] ?? "#404062";
      diamond(ctx, sx, sy, TILE_W / 4 + 0.6, TILE_H / 4 + 0.6);
      ctx.fillStyle = pick;
      ctx.fill();
      // bevel: lit upper edges, shaded lower edges
      line(ctx, sx - TILE_W / 8, sy, sx, sy - TILE_H / 8, "rgba(230,230,255,0.20)");
      line(ctx, sx, sy - TILE_H / 8, sx + TILE_W / 8, sy, "rgba(230,230,255,0.12)");
      line(ctx, sx - TILE_W / 8, sy, sx, sy + TILE_H / 8, "rgba(0,0,10,0.30)");
      line(ctx, sx, sy + TILE_H / 8, sx + TILE_W / 8, sy, "rgba(0,0,10,0.22)");
      // stone vein / wood grain + speckle
      const hv = hash(gx * 7 + i, gy * 7 + j, 5);
      if (hv % 3 === 0) {
        line(ctx, sx - 4, sy + 1, sx + 3, sy - 2, kind === "locked" ? "rgba(0,0,0,0.35)" : "rgba(200,200,240,0.16)");
      }
      ctx.fillStyle = hv % 5 === 0 ? "rgba(232,194,104,0.55)" : "rgba(220,220,255,0.20)";
      ctx.fillRect(sx - 3 + (hv % 6), sy - 1 + (hv % 3), 1, 0.8);
    }
  }
  // glossy reflection sweep
  poly(ctx, [[cx - 20, cy + 8], [cx - 6, cy - 10], [cx + 2, cy - 12], [cx - 12, cy + 10]], "rgba(255,255,255,0.07)");
  poly(ctx, [[cx + 8, cy + 9], [cx + 18, cy - 4], [cx + 22, cy - 2], [cx + 13, cy + 10]], "rgba(255,240,215,0.05)");
  ctx.restore();
  // grout + inlay borders
  diamond(ctx, cx, cy, TILE_W, TILE_H);
  ctx.strokeStyle = kind === "locked" ? "#1a1d2e" : "#22223a";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  diamond(ctx, cx, cy, TILE_W - 9, TILE_H - 4.5);
  ctx.strokeStyle = kind === "open" ? "rgba(170,170,220,0.38)" : "rgba(232,194,104,0.28)";
  ctx.lineWidth = 0.5;
  ctx.stroke();
  if (kind === "open") {
    // centre medallion: empty tile stays clearly readable
    diamond(ctx, cx, cy, 15, 7.5);
    ctx.strokeStyle = "rgba(232,194,104,0.45)";
    ctx.stroke();
    diamond(ctx, cx, cy, 7, 3.5);
    ctx.fillStyle = "rgba(232,194,104,0.30)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,215,0.65)";
    ctx.fillRect(cx - 0.5, cy - 0.5, 1, 1);
  } else if (kind === "locked") {
    // covered boards: nail heads at the corners
    ctx.fillStyle = "rgba(200,200,220,0.35)";
    for (const [dx, dy] of [[-18, 0], [18, 0], [0, -9], [0, 9]] as const) {
      ctx.fillRect(cx + dx - 0.5, cy + dy - 0.5, 1, 1);
    }
  }
}

// ---------- board ----------

export function drawBoard(ctx: CanvasRenderingContext2D, view: BoardView) {
  const { game, customers, buildType, selectedRoomId, moveMode, moveRoomId, moveCursor, tick, popups } = view;
  const cam = view.camera ?? { scale: 1, tx: 0, ty: 0 };
  const labelMode: LabelMode = view.labelMode ?? "compact";
  // CSS px -> world units for screen-constant labels (see drawPill).
  const unit = 1 / (cam.scale * Math.max(0.5, view.uiScale ?? 1));
  // Room/reception labels are collected while rooms draw, then laid
  // out with collision avoidance and drawn UNDER the characters, so
  // a pill can never cover a guest or the cleaner.
  interface LabelJob {
    anchorX: number;
    topY: number;
    text: string;
    fontPx: number;
    fg: string;
    border: string;
    priority: number;
    align?: "center" | "left" | "right";
    /** Vertical nudge direction when dodging a collision. */
    dodge: 1 | -1;
  }
  const labelJobs: LabelJob[] = [];
  // Logical 400x264 space on an 800x528 backing store, under the map
  // camera (pinch zoom / pan). The world always covers the viewport
  // (pan is clamped in App), and rendering through the transform
  // keeps the full backing resolution at any zoom.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0d0d1a";
  ctx.fillRect(0, 0, BACKING_W, BACKING_H);
  ctx.setTransform(
    RENDER_SCALE * cam.scale,
    0,
    0,
    RENDER_SCALE * cam.scale,
    RENDER_SCALE * cam.tx,
    RENDER_SCALE * cam.ty,
  );
  ctx.imageSmoothingEnabled = false;

  // night backdrop: banded sky, pixel stars, glowing crescent moon,
  // distant rooftops with lit windows behind the shop walls
  const skyBands = ["#0d0d1a", "#121224", "#171730", "#1d1d3a", "#232344"];
  skyBands.forEach((band, i) => {
    ctx.fillStyle = band;
    ctx.fillRect(0, i * 20, CANVAS_W, 20);
  });
  ctx.fillStyle = "#151528";
  ctx.fillRect(0, 100, CANVAS_W, CANVAS_H - 100);
  for (let i = 0; i < 150; i++) {
    const sx = hash(i, 7, 1) % CANVAS_W;
    const sy = hash(i, 13, 2) % 88;
    const big = i % 11 === 0;
    ctx.fillStyle = i % 5 === 0 ? "#d4a94e" : i % 3 === 0 ? "#8a8ac0" : "#4a4a72";
    ctx.fillRect(sx, sy, big ? 1.5 : 1, big ? 1.5 : 1);
    if (big) sparklePx(ctx, sx + 0.5, sy + 0.5, "rgba(255,233,168,0.8)", 1.4);
  }
  // pixel clouds drifting over the rooftops
  for (const [clx, cly, w] of [[36, 16, 52], [150, 8, 64], [272, 20, 46]] as const) {
    ctx.fillStyle = "rgba(70,70,110,0.35)";
    ctx.fillRect(clx, cly, w, 5);
    ctx.fillRect(clx + 8, cly - 3.5, w - 20, 4);
    ctx.fillRect(clx + 4, cly + 4.5, w - 14, 3);
    ctx.fillStyle = "rgba(140,140,190,0.20)";
    ctx.fillRect(clx + 6, cly - 1, w - 24, 1.4);
  }
  // moon with halo + craters
  glow(ctx, 364, 18, 17, "232,217,168");
  ctx.fillStyle = "#e8d9a8";
  ctx.fillRect(358, 11, 13, 13);
  ctx.fillRect(356, 14, 2, 7);
  ctx.fillStyle = "#cbb87e";
  ctx.fillRect(360, 15, 2, 2);
  ctx.fillRect(362, 20, 1.5, 1.5);
  ctx.fillStyle = "#121224";
  ctx.fillRect(364, 8, 12, 12);
  ctx.fillRect(362, 11, 2, 6);
  // skyline silhouettes (walls cover their bases)
  for (let i = 0; i < 13; i++) {
    const bw = 26 + (hash(i, 31, 1) % 22);
    const bx = i * 32 - 8 + (hash(i, 37, 2) % 8);
    const bh = 34 + (hash(i, 41, 3) % 34);
    const by = 96 - bh;
    ctx.fillStyle = i % 2 ? "#191930" : "#1e1e38";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillRect(bx + bw / 2 - 1, by - 5, 2, 5);
    ctx.fillStyle = "#c1273f";
    ctx.fillRect(bx + bw / 2 - 0.7, by - 6.4, 1.4, 1.4);
    for (let wy = 0; wy < 5; wy++) {
      for (let wx = 0; wx < 4; wx++) {
        if (hash(i * 9 + wx, wy, 4) % 3 === 0) continue;
        ctx.fillStyle = hash(wx, i + wy, 6) % 4 === 0 ? "#ff8a96" : "#e8c268";
        ctx.globalAlpha = 0.35 + (hash(i, wx + wy, 7) % 50) / 100;
        ctx.fillRect(bx + 3 + wx * (bw / 4.4), by + 5 + wy * (bh / 5.6), 2, 2.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  // outer stone apron: paved border with iso seams and speckles
  const [gx0, gy0] = project(-0.7, -0.7);
  const [gx1, gy1] = project(GRID_W + 0.7, -0.7);
  const [gx2, gy2] = project(GRID_W + 0.7, GRID_H + 0.7);
  const [gx3, gy3] = project(-0.7, GRID_H + 0.7);
  poly(ctx, [[gx0, gy0], [gx1, gy1], [gx2, gy2], [gx3, gy3]], "#2e3348");
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(gx0, gy0);
  ctx.lineTo(gx1, gy1);
  ctx.lineTo(gx2, gy2);
  ctx.lineTo(gx3, gy3);
  ctx.closePath();
  ctx.clip();
  for (let i = -8; i < 22; i++) {
    const [ax, ay] = project(i * 0.5, -0.9);
    const [bx, by] = project(i * 0.5, GRID_H + 0.9);
    line(ctx, ax, ay, bx, by, "rgba(0,0,10,0.28)");
    const [cx2, cy2] = project(-0.9, i * 0.5);
    const [dx, dy] = project(GRID_W + 0.9, i * 0.5);
    line(ctx, cx2, cy2, dx, dy, "rgba(0,0,10,0.24)");
  }
  for (let i = 0; i < 130; i++) {
    const fx = -0.65 + (hash(i, 21, 3) % 830) / 100;
    const fy = -0.65 + (hash(i, 29, 4) % 730) / 100;
    const [bx, by] = project(fx, fy);
    ctx.fillStyle = i % 4 === 0 ? "rgba(232,194,104,0.35)" : i % 2 ? "#454c6e" : "#232840";
    ctx.fillRect(bx, by, 1.4, 0.9);
  }
  ctx.restore();
  poly(ctx, [[gx3, gy3], [gx2, gy2], [gx2, gy2 + 8], [gx3, gy3 + 8]], "#20243a");
  poly(ctx, [[gx1, gy1], [gx2, gy2], [gx2, gy2 + 8], [gx1, gy1 + 8]], "#262c44");

  // platform sides: paneled stone with gold studs
  const [px1, py1] = project(GRID_W, 0);
  const [px2, py2] = project(GRID_W, GRID_H);
  const [px3, py3] = project(0, GRID_H);
  poly(ctx, [[px3, py3], [px2, py2], [px2, py2 + 10], [px3, py3 + 10]], "#262640");
  poly(ctx, [[px1, py1], [px2, py2], [px2, py2 + 10], [px1, py1 + 10]], "#30304e");
  line(ctx, px3, py3 + 1, px2, py2 + 1, "rgba(232,194,104,0.55)");
  line(ctx, px1, py1 + 1, px2, py2 + 1, "rgba(232,194,104,0.45)");
  line(ctx, px3, py3 + 8.6, px2, py2 + 8.6, "rgba(0,0,0,0.5)");
  line(ctx, px1, py1 + 8.6, px2, py2 + 8.6, "rgba(0,0,0,0.45)");
  for (let i = 0; i <= GRID_W; i++) {
    const [sx, sy] = project(i, GRID_H);
    line(ctx, sx, sy + 1, sx, sy + 9.5, "rgba(0,0,0,0.4)");
    ctx.fillStyle = "#e8c268";
    ctx.fillRect(sx - 0.7, sy + 4.4, 1.4, 1.4);
  }
  for (let i = 0; i <= GRID_H; i++) {
    const [sx, sy] = project(GRID_W, i);
    line(ctx, sx, sy + 1, sx, sy + 9.5, "rgba(0,0,0,0.35)");
    ctx.fillStyle = "#d4a94e";
    ctx.fillRect(sx - 0.7, sy + 4.4, 1.4, 1.4);
  }

  // tall back walls: damask wallpaper, wainscoting, posters, sconces
  const wallH = 44;
  for (let x = 0; x < GRID_W; x++) {
    drawWallSegment(
      ctx,
      project(x, 0),
      project(x + 1, 0),
      wallH,
      x % 2 ? "#3d3d63" : "#43436c",
      "#2c2c48",
      x,
      x % 2 === 1 ? (POSTER_ART[(x >> 1) % POSTER_ART.length] ?? null) : null,
      x % 2 === 0,
    );
  }
  for (let y = 0; y < GRID_H; y++) {
    drawWallSegment(
      ctx,
      project(0, y),
      project(0, y + 1),
      wallH,
      y % 2 ? "#343457" : "#3a3a60",
      "#262640",
      y + 20,
      y % 2 === 0 ? (POSTER_ART[((y >> 1) + 2) % POSTER_ART.length] ?? null) : null,
      y % 2 === 1,
    );
  }
  // fluted pillars at corners and every other bay
  for (const [px, py] of [[0, 0], [2, 0], [4, 0], [6, 0], [GRID_W, 0], [0, 2], [0, 4], [0, GRID_H]] as const) {
    drawPillar(ctx, project(px, py), wallH + 3);
  }
  // string-light swags sagging between pillars, warm glow halos
  const swag = (a: Pt2, b: Pt2, phase: number) => {
    const bulbs = 9;
    let prev: Pt2 | null = null;
    for (let i = 0; i <= bulbs; i++) {
      const t = i / bulbs;
      const p = lerp2(a, b, t);
      p[1] += Math.sin(t * Math.PI) * 6;
      if (prev) line(ctx, prev[0], prev[1] - 1, p[0], p[1] - 1, "rgba(10,8,16,0.8)", 0.6);
      prev = p;
      if (i === 0 || i === bulbs) continue;
      const col = (i + phase) % 3;
      glow(ctx, p[0], p[1] + 1, 5.5, col === 0 ? "232,194,104" : col === 1 ? "255,138,150" : "177,140,255");
      ctx.fillStyle = col === 0 ? "#ffe9a8" : col === 1 ? "#ffb3c0" : "#d9c8ff";
      ctx.fillRect(p[0] - 1, p[1], 2, 2.4);
      ctx.fillStyle = "#3a2a20";
      ctx.fillRect(p[0] - 0.6, p[1] - 1.4, 1.2, 1.4);
    }
  };
  for (const x of [0, 2, 4]) {
    const a = project(x, 0);
    const b = project(x + 2, 0);
    swag([a[0], a[1] - wallH + 2], [b[0], b[1] - wallH + 2], x);
  }
  {
    const a = project(6, 0);
    const b = project(GRID_W, 0);
    swag([a[0], a[1] - wallH + 2], [b[0], b[1] - wallH + 2], 1);
  }
  for (const y of [0, 2, 4]) {
    const a = project(0, y);
    const b = project(0, y + 2);
    swag([a[0], a[1] - wallH + 2], [b[0], b[1] - wallH + 2], y + 1);
  }

  // Tile -> room, footprint-aware: a merged room claims every tile
  // it occupies, and is drawn once as one larger scene below.
  const roomAt = new Map<string, Room>();
  for (const r of game.rooms)
    for (const t of roomTiles(r)) roomAt.set(`${t.x},${t.y}`, r);
  const pulse = Math.floor(tick / 4) % 2 === 0;
  const pickedRoom = moveRoomId
    ? game.rooms.find((r) => r.id === moveRoomId)
    : undefined;
  /** True when the picked-up room's whole footprint fits anchored
   *  at (tx, ty): every tile unlocked, no reception, no other room. */
  const footprintFits = (tx: number, ty: number): boolean => {
    if (!pickedRoom) return false;
    return roomTiles({ x: tx, y: ty, w: roomW(pickedRoom), h: roomH(pickedRoom) }).every(
      (t) =>
        t.x >= 0 && t.y >= 0 && t.x < GRID_W && t.y < GRID_H &&
        isUnlocked(t.x, t.y, game.landLevel) &&
        !isReceptionTile(t.x, t.y) &&
        (roomAt.get(`${t.x},${t.y}`)?.id ?? pickedRoom.id) === pickedRoom.id,
    );
  };

  // floor tiles: bevelled slate stone / covered boards / room wood,
  // with inlay borders and gloss; build highlight stays unmistakable
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const [cx, cy] = project(x + 0.5, y + 0.5);
      const unlocked = isUnlocked(x, y, game.landLevel);
      const room = roomAt.get(`${x},${y}`);
      if (isReceptionTile(x, y)) {
        // fixed reception room floor: deep red boards under the rug
        drawFloorTile(ctx, x, y, "room", "#5e1424");
      } else if (room) {
        drawFloorTile(ctx, x, y, "room", ROOM_DEFS[room.type].floor);
        if (!isMergedRoom(room)) {
          // ornate rug over the room boards
          diamond(ctx, cx, cy, TILE_W - 13, TILE_H - 6.5);
          ctx.fillStyle = "rgba(110,14,32,0.55)";
          ctx.fill();
          ctx.strokeStyle = "rgba(232,194,104,0.65)";
          ctx.lineWidth = 0.7;
          ctx.stroke();
          diamond(ctx, cx, cy, TILE_W - 21, TILE_H - 10.5);
          ctx.strokeStyle = "rgba(232,194,104,0.35)";
          ctx.lineWidth = 0.5;
          ctx.stroke();
          for (const [dx, dy] of [[-15, 0], [15, 0], [0, -6], [0, 6]] as const) {
            diamond(ctx, cx + dx, cy + dy, 5, 2.6);
            ctx.fillStyle = "rgba(232,194,104,0.5)";
            ctx.fill();
          }
        } else if (x === room.x && y === room.y) {
          // One grand rug spanning the whole merged footprint,
          // drawn once at the anchor tile (not repeated per tile).
          const inset = 0.14;
          const rug: Pt2[] = [
            project(room.x + inset, room.y + inset),
            project(room.x + roomW(room) - inset, room.y + inset),
            project(room.x + roomW(room) - inset, room.y + roomH(room) - inset),
            project(room.x + inset, room.y + roomH(room) - inset),
          ];
          poly(ctx, rug, "rgba(110,14,32,0.55)");
          ctx.beginPath();
          rug.forEach(([px2, py2], i) =>
            i === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2),
          );
          ctx.closePath();
          ctx.strokeStyle = "rgba(232,194,104,0.75)";
          ctx.lineWidth = 0.9;
          ctx.stroke();
          const [mcx, mcy] = project(room.x + roomW(room) / 2, room.y + roomH(room) / 2);
          diamond(ctx, mcx, mcy, 22, 11);
          ctx.strokeStyle = "rgba(232,194,104,0.5)";
          ctx.lineWidth = 0.6;
          ctx.stroke();
          diamond(ctx, mcx, mcy, 8, 4);
          ctx.fillStyle = "rgba(232,194,104,0.45)";
          ctx.fill();
        }
      } else {
        drawFloorTile(ctx, x, y, unlocked ? "open" : "locked", null);
      }
      if (buildType || moveRoomId) {
        const greenTile = () => {
          diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
          ctx.fillStyle = pulse ? "rgba(53,208,127,0.50)" : "rgba(53,208,127,0.34)";
          ctx.fill();
          ctx.strokeStyle = "#35d07f";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          diamond(ctx, cx, cy, TILE_W - 11, TILE_H - 5.5);
          ctx.strokeStyle = "rgba(180,255,215,0.85)";
          ctx.lineWidth = 0.7;
          ctx.stroke();
          sparklePx(ctx, cx, cy - 3, "#d8ffe9", 1.6);
        };
        if (pickedRoom) {
          // Move mode: green = anchor tiles where the picked room's
          // WHOLE footprint fits; its current footprint stays gold
          // (tap = cancel); everything else is invalid (red).
          if (roomContainsTile(pickedRoom, x, y)) {
            diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
            ctx.fillStyle = "rgba(232,194,104,0.28)";
            ctx.fill();
            ctx.strokeStyle = "#e8c268";
            ctx.lineWidth = 1.8;
            ctx.stroke();
          } else if (footprintFits(x, y)) {
            greenTile();
          } else if (isReceptionTile(x, y) || room) {
            diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
            ctx.strokeStyle = "rgba(193,39,63,0.85)";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            if (isReceptionTile(x, y)) {
              line(ctx, cx - 7, cy - 3.5, cx + 7, cy + 3.5, "#ffb3c0", 1.4);
              line(ctx, cx + 7, cy - 3.5, cx - 7, cy + 3.5, "#ffb3c0", 1.4);
            }
          } else if (unlocked) {
            // Empty and unlocked, but the footprint would not fit
            // anchored here (merged room needs more room).
            diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
            ctx.fillStyle = "rgba(193,39,63,0.16)";
            ctx.fill();
            ctx.strokeStyle = "rgba(232,74,90,0.55)";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        } else if (isReceptionTile(x, y)) {
          diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
          ctx.fillStyle = "rgba(193,39,63,0.30)";
          ctx.fill();
          ctx.strokeStyle = "#e84a5a";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          line(ctx, cx - 7, cy - 3.5, cx + 7, cy + 3.5, "#ffb3c0", 1.4);
          line(ctx, cx + 7, cy - 3.5, cx - 7, cy + 3.5, "#ffb3c0", 1.4);
        } else if (unlocked && !room) {
          greenTile();
        } else if (room) {
          diamond(ctx, cx, cy, TILE_W - 3, TILE_H - 1.5);
          ctx.strokeStyle = "rgba(193,39,63,0.85)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      if (moveMode && moveCursor && moveCursor.x === x && moveCursor.y === y) {
        diamond(ctx, cx, cy, TILE_W + 1, TILE_H + 1);
        ctx.strokeStyle = pulse ? "#ffffff" : "#e8c268";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  // ---- fixed reception room （接待房） against the LEFT wall ----
  // Tiles (0,4)-(0,5); entrance door in the left wall (x = 0, y 5-6).
  // Desk + key board + ledger, waiting seats, rug, lamps, 「接待」 sign.
  {
    const rp = (x: number, y: number): Pt2 => project(x, y);
    // rug over both reception tiles
    poly(ctx, [rp(0.06, 4.06), rp(0.94, 4.06), rp(0.94, 5.94), rp(0.06, 5.94)], "#7d1024");
    poly(ctx, [rp(0.14, 4.14), rp(0.86, 4.14), rp(0.86, 5.86), rp(0.14, 5.86)], "#93162e");
    for (const [a, b] of [
      [rp(0.06, 4.06), rp(0.94, 4.06)],
      [rp(0.94, 4.06), rp(0.94, 5.94)],
      [rp(0.94, 5.94), rp(0.06, 5.94)],
      [rp(0.06, 5.94), rp(0.06, 4.06)],
    ] as const) line(ctx, a[0], a[1], b[0], b[1], "#e8c268", 1);
    for (let i = 0; i < 4; i++) {
      const [mx, my] = rp(0.5, 4.35 + i * 0.45);
      diamond(ctx, mx, my, 12, 6);
      ctx.strokeStyle = "rgba(232,194,104,0.75)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
      diamond(ctx, mx, my, 4.5, 2.4);
      ctx.fillStyle = "rgba(255,233,168,0.7)";
      ctx.fill();
    }
    // low parapets on the east edge (gap where guests walk out to
    // their rooms) and the south edge, gold rail + corner posts
    const parapet = (a: Pt2, b: Pt2) => {
      poly(ctx, [a, b, [b[0], b[1] - 8], [a[0], a[1] - 8]], "#3a2a44");
      line(ctx, a[0], a[1] - 8, b[0], b[1] - 8, "#e8c268", 1.2);
      line(ctx, a[0], a[1] - 4, b[0], b[1] - 4, "rgba(232,194,104,0.35)");
      for (const post of [a, b]) {
        ctx.fillStyle = "#23233a";
        ctx.fillRect(post[0] - 1.6, post[1] - 10.5, 3.2, 10.5);
        ctx.fillStyle = "#e8c268";
        ctx.fillRect(post[0] - 2.1, post[1] - 12, 4.2, 1.8);
        ctx.fillStyle = "#c1273f";
        ctx.fillRect(post[0] - 0.8, post[1] - 7.5, 1.6, 1.6);
      }
    };
    parapet(rp(1, 4), rp(1, 5.15));
    parapet(rp(1, 5.85), rp(1, 6));
    parapet(rp(1, 6), rp(0, 6));

    // key board on the left wall above the desk (wall segment y 4-5)
    {
      const a = rp(0, 4.12);
      const b = rp(0, 4.88);
      const quad = (t0: number, t1: number, up0: number, up1: number): Pt2[] => {
        const p0 = lerp2(a, b, t0);
        const p1 = lerp2(a, b, t1);
        return [
          [p0[0], p0[1] - up0],
          [p1[0], p1[1] - up0],
          [p1[0], p1[1] - up1],
          [p0[0], p0[1] - up1],
        ];
      };
      poly(ctx, quad(0, 1, 17, 36), "#171014");
      poly(ctx, quad(0.04, 0.96, 18.5, 34.5), "#2b2b44");
      poly(ctx, quad(0.04, 0.96, 32.5, 34.5), "#d4a94e");
      for (let r2 = 0; r2 < 2; r2++) {
        for (let i = 0; i < 4; i++) {
          const p = lerp2(a, b, 0.16 + i * 0.23);
          const ky = p[1] - 28 + r2 * 7;
          ctx.fillStyle = "#e8c268";
          ctx.fillRect(p[0] - 1.6, ky, 3.2, 3.2);
          ctx.fillRect(p[0] - 0.5, ky + 3.2, 1, 3);
          ctx.fillRect(p[0] - 0.5, ky + 5, 2.2, 1);
        }
      }
    }

    // entrance door in the LEFT wall (segment y 5-6): gold frame,
    // dark doorway with warm light, red curtains, 「入口」 sign
    {
      const a = rp(0, 5.14);
      const b = rp(0, 5.86);
      const doorQuad = (t0: number, t1: number, up0: number, up1: number): Pt2[] => {
        const p0 = lerp2(a, b, t0);
        const p1 = lerp2(a, b, t1);
        return [
          [p0[0], p0[1] - up0],
          [p1[0], p1[1] - up0],
          [p1[0], p1[1] - up1],
          [p0[0], p0[1] - up1],
        ];
      };
      const mid = lerp2(a, b, 0.5);
      glow(ctx, mid[0], mid[1] - 16, 17, "255,190,110");
      poly(ctx, doorQuad(-0.06, 1.06, 0, 36), "#d4a94e");
      poly(ctx, doorQuad(0, 1, 0, 34), "#2a1620");
      poly(ctx, doorQuad(0.12, 0.88, 0, 31), "rgba(255,205,140,0.22)");
      // curtains swept to both sides with gold tiebacks
      for (const [t0, t1] of [[0, 0.2], [0.8, 1]] as const) {
        poly(ctx, doorQuad(t0, t1, 2, 34), "#a31630");
        poly(ctx, doorQuad(t0 + 0.05, t0 + 0.1, 2, 34), "#8e1224");
        const tp = lerp2(a, b, (t0 + t1) / 2);
        ctx.fillStyle = "#e8c268";
        ctx.fillRect(tp[0] - 2.4, tp[1] - 15, 4.8, 1.8);
        ctx.fillRect(tp[0] - 0.6, tp[1] - 13.2, 1.2, 3.6);
      }
      // valance + sign
      poly(ctx, doorQuad(0, 1, 29, 34), "#a31630");
      for (let i = 0; i < 6; i++) {
        const p = lerp2(a, b, 0.08 + i * 0.17);
        ctx.fillStyle = "#e8c268";
        ctx.fillRect(p[0] - 0.8, p[1] - 30.6, 1.6, 2.2);
      }
      // Entrance sign stays screen-sized at any zoom (unit-scaled),
      // like every other label, instead of ballooning when pinched.
      if (labelMode !== "hidden") {
        const sw = 30 * unit;
        const sh = 15 * unit;
        ctx.fillStyle = "rgba(13,13,26,0.85)";
        ctx.fillRect(mid[0] - sw / 2, mid[1] - 38 - sh, sw, sh);
        ctx.strokeStyle = "#e8c268";
        ctx.lineWidth = Math.max(0.35, unit);
        ctx.strokeRect(mid[0] - sw / 2, mid[1] - 38 - sh, sw, sh);
        ctx.font = `bold ${10 * unit}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffe9a8";
        ctx.fillText("入口", mid[0], mid[1] - 38 - sh / 2);
        ctx.textBaseline = "alphabetic";
      }
      // lantern beside the door
      const lp = rp(0, 5.02);
      glow(ctx, lp[0], lp[1] - 24, 9, "255,184,78");
      ctx.fillStyle = "#e8c268";
      ctx.fillRect(lp[0] - 3, lp[1] - 29, 6, 1.8);
      ctx.fillRect(lp[0] - 3, lp[1] - 19.5, 6, 1.8);
      ctx.fillStyle = "#ffb84e";
      ctx.fillRect(lp[0] - 2.2, lp[1] - 27.2, 4.4, 7.7);
      ctx.fillStyle = "#fff3d0";
      ctx.fillRect(lp[0] - 1, lp[1] - 26, 2, 5);
      // welcome mat inside the door
      poly(ctx, [rp(0.04, 5.22), rp(0.52, 5.22), rp(0.52, 5.78), rp(0.04, 5.78)], "#8e1224");
      poly(ctx, [rp(0.1, 5.3), rp(0.46, 5.3), rp(0.46, 5.7), rp(0.1, 5.7)], "#a31630");
    }

    // reception desk: iso counter across tile (0,4), ledger + bell
    {
      const d00 = rp(0.08, 4.58);
      const d10 = rp(0.92, 4.58);
      const d11 = rp(0.92, 4.98);
      const d01 = rp(0.08, 4.98);
      const H = 13;
      poly(ctx, [d01, d11, [d11[0], d11[1] - H], [d01[0], d01[1] - H]], "#4a2a3a");
      poly(ctx, [d10, d11, [d11[0], d11[1] - H], [d10[0], d10[1] - H]], "#5c3648");
      poly(
        ctx,
        [[d00[0], d00[1] - H], [d10[0], d10[1] - H], [d11[0], d11[1] - H], [d01[0], d01[1] - H]],
        "#6e4458",
      );
      line(ctx, d01[0], d01[1] - H, d11[0], d11[1] - H, "#e8c268", 1.2);
      line(ctx, d01[0], d01[1] - 4, d11[0], d11[1] - 4, "rgba(232,194,104,0.4)");
      for (let i = 1; i < 4; i++) {
        const p = lerp2(d01, d11, i / 4);
        line(ctx, p[0], p[1] - 1, p[0], p[1] - H + 1, "rgba(0,0,0,0.35)");
      }
      // ledger book on the counter
      const lb = rp(0.34, 4.78);
      poly(
        ctx,
        [
          [lb[0] - 8, lb[1] - H - 2],
          [lb[0] + 2, lb[1] - H - 6],
          [lb[0] + 10, lb[1] - H - 2],
          [lb[0], lb[1] - H + 2],
        ],
        "#2b2b44",
      );
      poly(
        ctx,
        [
          [lb[0] - 6, lb[1] - H - 2.4],
          [lb[0] + 2, lb[1] - H - 5.4],
          [lb[0] + 8, lb[1] - H - 2.4],
          [lb[0], lb[1] - H + 0.6],
        ],
        "#f6f0e6",
      );
      line(ctx, lb[0] - 4, lb[1] - H - 2.6, lb[0] + 6, lb[1] - H - 2.6, "#8a8aa2", 0.6);
      // service bell + desk lamp
      const bell = rp(0.68, 4.74);
      glow(ctx, bell[0], bell[1] - H - 4, 8, "232,194,104");
      ctx.fillStyle = "#e8c268";
      ctx.fillRect(bell[0] - 3.4, bell[1] - H - 3.4, 6.8, 3);
      ctx.fillRect(bell[0] - 2, bell[1] - H - 5.4, 4, 2.2);
      ctx.fillStyle = "#fff3d0";
      ctx.fillRect(bell[0] - 1.4, bell[1] - H - 4.6, 1.6, 1.6);
      const lamp = rp(0.86, 4.66);
      ctx.fillStyle = "#3a2a20";
      ctx.fillRect(lamp[0] - 0.7, lamp[1] - H - 9, 1.4, 9);
      glow(ctx, lamp[0], lamp[1] - H - 12, 10, "255,184,78");
      ctx.fillStyle = "#ffb84e";
      ctx.fillRect(lamp[0] - 3.4, lamp[1] - H - 15, 6.8, 6);
      ctx.fillStyle = "#fff3d0";
      ctx.fillRect(lamp[0] - 1.6, lamp[1] - H - 13.6, 3.2, 3.6);
    }

    // waiting seats: bench along the east parapet + two chairs
    {
      const b0 = rp(0.78, 5.18);
      const b1 = rp(0.78, 5.82);
      poly(ctx, [b0, b1, [b1[0] + 7, b1[1] + 3.5], [b0[0] + 7, b0[1] + 3.5]], "#8e2438");
      poly(
        ctx,
        [
          [b0[0], b0[1] - 5],
          [b1[0], b1[1] - 5],
          [b1[0] + 7, b1[1] - 1.5],
          [b0[0] + 7, b0[1] - 1.5],
        ],
        "#a83a52",
      );
      line(ctx, b0[0], b0[1] - 5, b1[0], b1[1] - 5, "#e8c268", 0.8);
      for (const t of [0.2, 0.5, 0.8]) {
        const p = lerp2(b0, b1, t);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(p[0] + 2.4, p[1] - 3.4, 1.4, 1.4);
      }
      for (const [qx, qy] of [[0.22, 5.86], [0.58, 5.9]] as const) {
        const [cx2, cy2] = rp(qx, qy);
        diamond(ctx, cx2, cy2 - 4, 15, 7.5);
        ctx.fillStyle = "#a83a52";
        ctx.fill();
        ctx.strokeStyle = "#e8c268";
        ctx.lineWidth = 0.6;
        ctx.stroke();
        poly(ctx, [[cx2 - 7.5, cy2 - 4], [cx2, cy2], [cx2, cy2 + 3], [cx2 - 7.5, cy2 - 1]], "#5c2438");
        poly(ctx, [[cx2, cy2], [cx2 + 7.5, cy2 - 4], [cx2 + 7.5, cy2 - 1], [cx2, cy2 + 3]], "#6e2c44");
      }
    }

    // 「接待」 pill above the desk, laid out with the room labels
    // (screen-constant size, collision-aware, under characters).
    if (labelMode !== "hidden") {
      const [sx, sy] = rp(0.5, 4.5);
      labelJobs.push({
        anchorX: sx - 18,
        topY: sy - 62 - 17 * unit,
        text: labelMode === "detail" ? "接待房" : "接待",
        fontPx: 11,
        fg: "#f3e9dc",
        border: "rgba(232,194,104,0.85)",
        priority: 40,
        dodge: -1,
      });
    }
  }

  // rooms, back to front. A merged room is drawn ONCE as one
  // larger scene over its whole footprint (walls, parapets and
  // the size-tier diorama illustration all span the footprint),
  // never as repeated 1x1 tiles.
  const sortedRooms = [...game.rooms].sort(
    (a, b) => a.x + a.y - (b.x + b.y) || roomArea(b) - roomArea(a),
  );
  for (const room of sortedRooms) {
    const def = ROOM_DEFS[room.type];
    const rw = roomW(room);
    const rh = roomH(room);
    const area = roomArea(room);
    const tier = roomSizeTier(room);
    const scale = Math.min(2, Math.sqrt(area));
    const [cx, cy] = project(room.x + rw / 2, room.y + rh / 2);
    const top = project(room.x, room.y);
    const right = project(room.x + rw, room.y);
    const left = project(room.x, room.y + rh);
    const bottom = project(room.x + rw, room.y + rh);
    const H = tier === "grand" ? 46 : tier === "lux" ? 40 : tier === "wide" ? 34 : 30;
    // back walls
    poly(ctx, [top, right, [right[0], right[1] - H], [top[0], top[1] - H]], def.wall);
    poly(ctx, [left, top, [top[0], top[1] - H], [left[0], left[1] - H]], def.wallDark);
    // wallpaper: vertical panel stripes following each wall's slope,
    // count scaling with each wall's length in tiles
    for (let s = 1; s < 6 * rh; s++) {
      const t = s / (6 * rh);
      const lx = left[0] + (top[0] - left[0]) * t;
      const ly = left[1] + (top[1] - left[1]) * t;
      line(ctx, lx, ly - 2, lx, ly - H + 2, "rgba(255,235,200,0.13)");
    }
    for (let s = 1; s < 6 * rw; s++) {
      const t = s / (6 * rw);
      const rx = top[0] + (right[0] - top[0]) * t;
      const ry = top[1] + (right[1] - top[1]) * t;
      line(ctx, rx, ry - 2, rx, ry - H + 2, "rgba(255,235,200,0.10)");
    }
    // damask diamond pattern + inset ornate panels + sconce glows
    for (let r2 = 0; r2 < 3; r2++) {
      for (let i = 0; i < 6 * rh; i++) {
        const t = (i + 0.5) / (6 * rh);
        const lx2 = left[0] + (top[0] - left[0]) * t;
        const ly2 = left[1] + (top[1] - left[1]) * t - 10 - r2 * 7;
        ctx.fillStyle = "rgba(255,235,200,0.16)";
        ctx.fillRect(lx2 - 0.7, ly2 - 0.7, 1.4, 1.4);
      }
      for (let i = 0; i < 6 * rw; i++) {
        const t = (i + 0.5) / (6 * rw);
        const rx2 = top[0] + (right[0] - top[0]) * t;
        const ry2 = top[1] + (right[1] - top[1]) * t - 10 - r2 * 7;
        ctx.fillStyle = "rgba(255,235,200,0.16)";
        ctx.fillRect(rx2 - 0.7, ry2 - 0.7, 1.4, 1.4);
      }
    }
    // merged rooms: chandelier glow + hanging crystals over the
    // centre, grander with each size tier
    if (area > 1) {
      const chY = top[1] - H + 6;
      glow(ctx, cx, chY + 8, 10 * scale, "232,194,104");
      line(ctx, cx, chY - 8, cx, chY + 2, "rgba(232,194,104,0.8)", 0.8);
      ctx.fillStyle = "#ffe9a8";
      const crystals = tier === "grand" ? 7 : tier === "lux" ? 5 : 3;
      for (let i = 0; i < crystals; i++) {
        const ox = (i - (crystals - 1) / 2) * 6 * scale;
        const oy = Math.abs(i - (crystals - 1) / 2) * 1.6;
        ctx.fillRect(cx + ox - 1, chY + 2 + oy, 2, 3.4);
        sparklePx(ctx, cx + ox, chY + 4 + oy, "rgba(255,243,208,0.95)", 1.2);
      }
      line(ctx, cx - crystals * 3 * scale, chY + 2, cx + crystals * 3 * scale, chY + 2, "rgba(232,194,104,0.7)", 0.8);
    }
    for (const [ax, ay, bx2, by2] of [
      [left[0] + 5, left[1] - 4, top[0] - 3, top[1] - 4],
      [top[0] + 3, top[1] - 4, right[0] - 5, right[1] - 4],
    ] as const) {
      poly(ctx, [[ax, ay], [bx2, by2], [bx2, by2 - H + 9], [ax, ay - H + 9]], "rgba(255,235,200,0.05)");
      line(ctx, ax, ay - H + 9, bx2, by2 - H + 9, "rgba(232,194,104,0.35)");
    }
    for (const [sx2, sy2] of [[left[0] + 8, left[1] - H + 12], [right[0] - 8, right[1] - H + 12]] as const) {
      ctx.fillStyle = "rgba(232,194,104,0.28)";
      ctx.fillRect(sx2 - 4, sy2 - 4, 8, 8);
      ctx.fillStyle = "#fff3d0";
      ctx.fillRect(sx2 - 1, sy2 - 2.5, 2, 4);
      ctx.fillStyle = "#e8c268";
      ctx.fillRect(sx2 - 2, sy2 + 1.5, 4, 1.5);
    }
    line(ctx, left[0], left[1] - 7, top[0], top[1] - 7, "rgba(0,0,0,0.35)");
    line(ctx, top[0], top[1] - 7, right[0], right[1] - 7, "rgba(0,0,0,0.3)");
    // top trim: double line + corner finial
    line(ctx, left[0], left[1] - H, top[0], top[1] - H, def.trim, 1);
    line(ctx, top[0], top[1] - H, right[0], right[1] - H, def.trim, 1);
    line(ctx, left[0], left[1] - H + 2, top[0], top[1] - H + 2, "rgba(0,0,0,0.3)");
    line(ctx, top[0], top[1] - H + 2, right[0], right[1] - H + 2, "rgba(0,0,0,0.3)");
    ctx.fillStyle = def.trim;
    ctx.fillRect(top[0] - 1, top[1] - H - 2.5, 2, 2.5);
    ctx.fillRect(top[0] - 0.5, top[1] - H - 4, 1, 1.5);
    // level decor: gold stars along the top trim (Lv2/Lv3 rooms shine)
    for (let i = 0; i < room.level - 1; i++) {
      const sx = cx - 10 + i * 14;
      const sy = top[1] - H - 6;
      ctx.fillStyle = "#e8c268";
      ctx.fillRect(sx, sy, 3, 3);
      ctx.fillRect(sx + 1, sy - 2, 1, 7);
      ctx.fillRect(sx - 2, sy + 1, 7, 1);
    }
    if (room.level >= 3) {
      // grand rooms get a second trim line + corner finials
      line(ctx, left[0], left[1] - H + 4, top[0], top[1] - H + 4, def.trim, 0.5);
      line(ctx, top[0], top[1] - H + 4, right[0], right[1] - H + 4, def.trim, 0.5);
      ctx.fillStyle = def.trim;
      ctx.fillRect(left[0] - 1, left[1] - H - 2, 2, 2);
      ctx.fillRect(right[0] - 1, right[1] - H - 2, 2, 2);
    }
    // (installed equipment props are drawn on the floor below,
    // after the diorama panel and niche)
    // low front parapets: paneled wainscot, gold rail, corner posts
    poly(ctx, [left, bottom, [bottom[0], bottom[1] - 8], [left[0], left[1] - 8]], def.wallDark);
    poly(ctx, [bottom, right, [right[0], right[1] - 8], [bottom[0], bottom[1] - 8]], def.wall);
    for (let i = 1; i < 4 * rw; i++) {
      const lp = lerp2(left, bottom, i / (4 * rw));
      line(ctx, lp[0], lp[1] - 1, lp[0], lp[1] - 7, "rgba(0,0,0,0.35)");
    }
    for (let i = 1; i < 4 * rh; i++) {
      const rp = lerp2(bottom, right, i / (4 * rh));
      line(ctx, rp[0], rp[1] - 1, rp[0], rp[1] - 7, "rgba(0,0,0,0.3)");
    }
    line(ctx, left[0], left[1] - 8, bottom[0], bottom[1] - 8, def.trim, 1.2);
    line(ctx, bottom[0], bottom[1] - 8, right[0], right[1] - 8, def.trim, 1.2);
    line(ctx, left[0], left[1] - 4, bottom[0], bottom[1] - 4, "rgba(232,194,104,0.30)");
    line(ctx, bottom[0], bottom[1] - 4, right[0], right[1] - 4, "rgba(232,194,104,0.25)");
    // corner posts plus a post at every tile boundary along the front
    const posts: Pt2[] = [left, bottom, right];
    for (let i = 1; i < rw; i++) posts.push(project(room.x + i, room.y + rh));
    for (let i = 1; i < rh; i++) posts.push(project(room.x + rw, room.y + i));
    for (const post of posts) {
      ctx.fillStyle = "#23233a";
      ctx.fillRect(post[0] - 1.6, post[1] - 10.5, 3.2, 10.5);
      ctx.fillStyle = def.trim;
      ctx.fillRect(post[0] - 2.1, post[1] - 12, 4.2, 1.8);
      ctx.fillStyle = "#c1273f";
      ctx.fillRect(post[0] - 0.8, post[1] - 7.5, 1.6, 1.6);
    }
    // High-detail room illustration as an ornate diorama panel.
    // The artwork is the size tier's own design (wide/lux/grand
    // interiors are different illustrations, not the 1x1 scaled),
    // and the panel itself grows with the footprint.
    {
      const art = roomArt(room.type, tier);
      // Kept small and clipped inside the footprint's back wall so
      // the illustration reads as wall decor, not a billboard
      // covering the floor and the guests (full art is in the panel).
      const aw = Math.min(24 * scale, (rw + rh) * 12);
      const ah = aw * 0.62;
      const ax = cx - aw / 2 + 6 * scale;
      const ay = top[1] - H + 5;
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(ax + 2, ay + 3, aw, ah);
      ctx.fillStyle = "#23233a";
      ctx.fillRect(ax, ay, aw, ah);
      if (art) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.beginPath();
        ctx.rect(ax + 1.5, ay + 1.5, aw - 3, ah - 3);
        ctx.clip();
        // cover-crop the square art into the panel, keeping its detail
        const srcH = art.naturalHeight * ((ah - 3) / (aw - 3));
        ctx.drawImage(art, 0, (art.naturalHeight - srcH) / 2, art.naturalWidth, srcH, ax + 1.5, ay + 1.5, aw - 3, ah - 3);
        // glass sheen across the diorama
        poly(ctx, [[ax + 6, ay + ah], [ax + 20, ay], [ax + 28, ay], [ax + 14, ay + ah]], "rgba(255,255,255,0.08)");
        ctx.restore();
        ctx.imageSmoothingEnabled = false;
      }
      ctx.strokeStyle = def.trim;
      ctx.lineWidth = 1;
      ctx.strokeRect(ax + 0.5, ay + 0.5, aw - 1, ah - 1);
      ctx.strokeStyle = "rgba(106,106,154,0.9)";
      ctx.lineWidth = 0.5;
      ctx.strokeRect(ax + 2.5, ay + 2.5, aw - 5, ah - 5);
      ctx.fillStyle = "#e8c268";
      for (const [ox, oy] of [[ax, ay], [ax + aw - 5, ay], [ax, ay + ah - 5], [ax + aw - 5, ay + ah - 5]] as const) {
        ctx.fillRect(ox, oy, 5, 1.4);
        ctx.fillRect(ox + (ox === ax ? 0 : 3.6), oy, 1.4, 5);
      }
      if (room.level >= 2) {
        ctx.fillStyle = "rgba(255,233,168,0.9)";
        ctx.fillRect(ax + aw / 2 - 1, ay - 3, 2, 2);
        ctx.fillRect(ax + 8, ay - 2, 1.6, 1.6);
        ctx.fillRect(ax + aw - 10, ay - 2, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    // bench block with tufted cushion (grows with the footprint)
    const bx = cx + 13 * scale;
    const by = cy + 6 + (rh - 1) * 5;
    diamond(ctx, bx, by - 5 * scale, 19 * scale, 9.5 * scale);
    ctx.fillStyle = def.trim;
    ctx.fill();
    diamond(ctx, bx, by - 5 * scale, 13 * scale, 6.5 * scale);
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(bx - 3.5 * scale, by - 6 * scale, 1.4, 1.4);
    ctx.fillRect(bx + 2.5 * scale, by - 6 * scale, 1.4, 1.4);
    ctx.fillRect(bx - 0.5, by - 4 * scale, 1.4, 1.4);
    poly(ctx, [[bx - 9.5 * scale, by - 5 * scale], [bx, by - 0.25 * scale], [bx, by + 4], [bx - 9.5 * scale, by - 1]], def.wallDark);
    poly(ctx, [[bx, by - 0.25 * scale], [bx + 9.5 * scale, by - 5 * scale], [bx + 9.5 * scale, by - 1], [bx, by + 4]], def.wall);
    // standing furniture: glossy detailed prop art in an arched niche
    // (stocking rack / zentai mannequin / throne),
    // with the pixel furniture sprite as a small front accent
    {
      const prop = loadArt(PROP_ART_SRC[room.type]);
      const nw = 13 * scale;
      const nh = 17 * scale;
      const nx = cx - 19 * scale;
      const ny = cy + 6 - nh;
      shadow(ctx, cx - 13 * scale, cy + 6);
      glow(ctx, cx - 13 * scale, cy - 7 * scale, 9 * scale, "232,194,104");
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(nx + 1.5, ny + 2.5, nw, nh);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(nx, ny + nh);
      ctx.lineTo(nx, ny + nw / 2);
      ctx.arc(nx + nw / 2, ny + nw / 2, nw / 2, Math.PI, 0);
      ctx.lineTo(nx + nw, ny + nh);
      ctx.closePath();
      ctx.fillStyle = "#23233a";
      ctx.fill();
      ctx.clip();
      if (prop) {
        ctx.imageSmoothingEnabled = true;
        const sw = prop.naturalWidth * 0.7;
        const sh = prop.naturalHeight * 0.78;
        ctx.drawImage(prop, (prop.naturalWidth - sw) / 2, prop.naturalHeight * 0.1, sw, sh, nx, ny, nw, nh);
        poly(ctx, [[nx + 3, ny + nh], [nx + 11, ny], [nx + 15, ny], [nx + 7, ny + nh]], "rgba(255,255,255,0.10)");
        ctx.imageSmoothingEnabled = false;
      }
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(nx, ny + nh);
      ctx.lineTo(nx, ny + nw / 2);
      ctx.arc(nx + nw / 2, ny + nw / 2, nw / 2, Math.PI, 0);
      ctx.lineTo(nx + nw, ny + nh);
      ctx.strokeStyle = def.trim;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = def.trim;
      ctx.fillRect(nx - 1.5, ny + nh - 1, nw + 3, 2);
      sparklePx(ctx, cx - 19 * scale, cy - 15 * scale, "rgba(255,255,255,0.9)", 1.1);
      sparklePx(ctx, cx - 6 * scale, cy - 10 * scale, "rgba(232,194,104,0.95)", 1);
    }
    // Installed equipment on the map is just a row of tiny gold
    // dots along the front floor (one per bought item, max 3) —
    // the labelled props live in the room panel, so thumbnails no
    // longer cover guests here. Dots stay screen-sized at any zoom.
    if (labelMode !== "hidden" && room.equipment.length > 0) {
      const r = 3 * unit;
      const gap = 9 * unit;
      const startX = cx - ((room.equipment.length - 1) * gap) / 2;
      const dy = bottom[1] - 7 * unit;
      room.equipment.slice(0, 3).forEach((_, i) => {
        ctx.beginPath();
        ctx.arc(startX + i * gap, dy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#e8c268";
        ctx.fill();
        ctx.strokeStyle = "rgba(13,13,26,0.9)";
        ctx.lineWidth = Math.max(0.3, unit);
        ctx.stroke();
      });
    }
    // footprint outline (the whole merged rectangle, not one tile)
    const footprintOutline = (grow: number, style: string, width: number) => {
      const pts: Pt2[] = [
        [top[0], top[1] - grow],
        [right[0] + grow, right[1]],
        [bottom[0], bottom[1] + grow],
        [left[0] - grow, left[1]],
      ];
      ctx.beginPath();
      pts.forEach(([px2, py2], i) =>
        i === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2),
      );
      ctx.closePath();
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    // move mode: every room is tappable, hint with a soft gold outline
    if (moveMode && selectedRoomId !== room.id) {
      footprintOutline(2, pulse ? "rgba(232,194,104,0.55)" : "rgba(232,194,104,0.3)", 0.8);
    }
    // selected / picked-up outline
    if (selectedRoomId === room.id) {
      footprintOutline(2, pulse ? "#e8c268" : "#d4a94e", 1.2);
      footprintOutline(-2, "rgba(232,194,104,0.55)", 0.6);
    }
    // Labels are queued, not drawn here: they are laid out after
    // every room (collision avoidance) and drawn under the
    // characters. Compact mode keeps the map clean — short name
    // only for merged/selected rooms or when zoomed in, occupancy
    // only when someone is inside, a small badge when dirty.
    const occ = customers.filter(
      (c) =>
        c.state === "inRoom" &&
        (c.roomId === room.id ||
          (c.roomId == null && roomContainsTile(room, Math.floor(c.x), Math.floor(c.y)))),
    ).length;
    const cap = roomCapacity(room);
    if (labelMode !== "hidden") {
      const selected = selectedRoomId === room.id;
      const showName =
        labelMode === "detail" || selected || isMergedRoom(room) || cam.scale >= 1.5;
      if (showName) {
        const sizeLabel = roomSizeLabel(room);
        const text =
          labelMode === "detail"
            ? def.name +
              (sizeLabel ? ` ${sizeLabel}` : "") +
              (room.level > 1 ? ` Lv${room.level}` : "")
            : def.short +
              (isMergedRoom(room) ? ` ${rw}×${rh}` : "") +
              (room.level > 1 ? ` Lv${room.level}` : "");
        labelJobs.push({
          anchorX: cx,
          topY: top[1] - H - 20 * unit,
          text,
          fontPx: 11.5,
          fg: "#f3e9dc",
          border: selected ? "#e8c268" : "rgba(168,164,192,0.55)",
          priority: selected ? 100 : isMergedRoom(room) ? 70 : 50,
          dodge: -1,
        });
      }
      if (labelMode === "detail" || occ > 0) {
        // Bottom-right edge of the footprint, out of the guests' way.
        const mx = (bottom[0] + right[0]) / 2;
        const my = (bottom[1] + right[1]) / 2;
        labelJobs.push({
          anchorX: mx,
          topY: my + 3 * unit,
          text:
            labelMode === "detail"
              ? `👥 ${occ}/${cap}人`
              : `👥${occ}/${cap}`,
          fontPx: 10.5,
          fg: occ > 0 ? "#b8ffd8" : "#c9c6e8",
          border: occ > 0 ? "rgba(53,208,127,0.8)" : "rgba(168,164,192,0.5)",
          priority: occ > 0 ? 60 : 30,
          dodge: 1,
        });
      }
      if (room.clean < 60) {
        // Small cleaning badge at the bottom-left edge.
        const mx = (left[0] + bottom[0]) / 2;
        const my = (left[1] + bottom[1]) / 2;
        labelJobs.push({
          anchorX: mx,
          topY: my + 3 * unit,
          text:
            labelMode === "detail"
              ? `🧹清潔 ${Math.round(room.clean)}%`
              : "🧹待清潔",
          fontPx: 10.5,
          fg: room.clean < 35 ? "#ffb3c0" : "#ffd98a",
          border: room.clean < 35 ? "rgba(232,74,90,0.85)" : "rgba(212,169,78,0.85)",
          priority: 65,
          dodge: 1,
        });
      }
    }
  }

  // front-edge dressing: rose planters and a corner lamp
  for (const [fx, fy] of [[0.35, GRID_H + 0.55], [3.4, GRID_H + 0.62], [6.55, GRID_H + 0.5]] as const) {
    const [qx, qy] = project(fx, fy);
    ctx.fillStyle = "#2b2b44";
    ctx.fillRect(qx - 11, qy - 6, 22, 7);
    ctx.fillStyle = "#4a4a72";
    ctx.fillRect(qx - 11, qy - 6, 22, 1.6);
    ctx.strokeStyle = "rgba(232,194,104,0.6)";
    ctx.lineWidth = 0.6;
    ctx.strokeRect(qx - 10.5, qy - 5.5, 21, 6);
    for (let i = 0; i < 9; i++) {
      const rx = qx - 9 + i * 2.3;
      const ry = qy - 8 - (hash(i, Math.round(fx * 10), 3) % 4);
      ctx.fillStyle = i % 2 ? "#2e5a3a" : "#3a6e48";
      ctx.fillRect(rx, ry, 3.4, 3.4);
      if (i % 2 === 0) {
        ctx.fillStyle = "#c1273f";
        ctx.fillRect(rx + 0.7, ry - 1.6, 2.2, 2.2);
        ctx.fillStyle = "#ff8a96";
        ctx.fillRect(rx + 1.2, ry - 1.1, 0.9, 0.9);
      }
    }
  }
  {
    const [lx, ly] = project(GRID_W + 0.45, GRID_H - 0.4);
    glow(ctx, lx, ly - 34, 14, "255,184,78");
    ctx.fillStyle = "#23233a";
    ctx.fillRect(lx - 1.1, ly - 30, 2.2, 30);
    ctx.fillStyle = "#4a4a72";
    ctx.fillRect(lx - 1.1, ly - 30, 0.9, 30);
    ctx.fillStyle = "#e8c268";
    ctx.fillRect(lx - 4.4, ly - 40, 8.8, 2.2);
    ctx.fillRect(lx - 4.4, ly - 29.6, 8.8, 2);
    ctx.fillStyle = "#ffb84e";
    ctx.fillRect(lx - 3.2, ly - 37.8, 6.4, 8.2);
    ctx.fillStyle = "#fff3d0";
    ctx.fillRect(lx - 1.4, ly - 36.4, 2.8, 5.4);
    sparklePx(ctx, lx, ly - 43, "#ffe9a8", 1.4);
  }

  // Lay out queued labels with collision avoidance: highest
  // priority (selected room, dirty badge, merged rooms) first;
  // a pill that would overlap an already-placed one nudges away
  // from its room in small steps, and in compact mode is dropped
  // rather than stacked unreadably. Drawn here — after rooms,
  // before staff/customers — so characters always render on top.
  {
    const placed: PillRect[] = [];
    const overlaps = (a: PillRect, b: PillRect) =>
      a.x < b.x + b.w + 2 * unit &&
      a.x + a.w + 2 * unit > b.x &&
      a.y < b.y + b.h + 2 * unit &&
      a.y + a.h + 2 * unit > b.y;
    const ordered = [...labelJobs].sort((a, b) => b.priority - a.priority);
    const toDraw: { rect: PillRect; job: (typeof labelJobs)[number] }[] = [];
    for (const job of ordered) {
      let rect = pillRect(ctx, unit, job.anchorX, job.topY, job.text, job.fontPx, job.align);
      let tries = 0;
      while (placed.some((p) => overlaps(rect, p)) && tries < 4) {
        tries += 1;
        rect = { ...rect, y: rect.y + job.dodge * (rect.h + 3 * unit) };
      }
      if (placed.some((p) => overlaps(rect, p)) && labelMode === "compact") continue;
      placed.push(rect);
      toDraw.push({ rect, job });
    }
    // Lowest priority first so the selected room's pill ends on top.
    for (const { rect, job } of toDraw.reverse()) {
      drawPill(ctx, rect, job.text, job.fg, job.border);
    }
  }

  // staff: same glossy characters as the customers, 52px tall, with a
  // small screen-constant name badge. Facing follows movement.
  const staffLabel = (sx: number, sy: number, text: string, color: string) => {
    if (labelMode === "hidden") return;
    const rect = pillRect(ctx, unit, sx, sy - 54 - 18 * unit, text, 10.5);
    drawPill(ctx, rect, text, color, color);
  };
  if (view.receptionistPos) {
    const [sx, sy] = project(view.receptionistPos[0], view.receptionistPos[1]);
    shadow(ctx, sx, sy);
    drawStaffCharacter(ctx, "receptionist", sx, sy, 52, { facing: view.receptionistFacing });
    // No staff badge here: the reception room's own 「接待」 pill
    // already labels this spot, and two pills would overlap.
  }
  if (view.cleanerPos) {
    const [sx, sy] = project(view.cleanerPos[0], view.cleanerPos[1]);
    shadow(ctx, sx, sy);
    const bob = Math.floor(tick / 3) % 2;
    drawStaffCharacter(ctx, "cleaner", sx, sy - bob, 52, {
      frame: Math.floor(tick / 3) % 2 === 1 ? 1 : 0,
      facing: view.cleanerFacing,
    });
    staffLabel(sx, sy - bob, "清潔", "#7ad8c8");
  }

  // customers, back to front
  const sorted = [...customers].sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const c of sorted) {
    const [sx, sy] = project(c.x, c.y);
    shadow(ctx, sx, sy);
    // Occupants stay visible inside their room: a soft gold ring on
    // the floor tile plus a gentle idle bob, so an occupied room
    // reads at 1x and rewards zooming in.
    if (c.state === "inRoom") {
      const pulseRing = 0.35 + 0.2 * Math.sin(tick / 6);
      ctx.save();
      ctx.strokeStyle = `rgba(232,194,104,${pulseRing.toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const bob =
      c.moving || c.state === "inRoom" ? Math.floor(tick / 2) % 2 : 0;
    // Guests arrive in a school-uniform look (classic/modern/casual),
    // keep it through reception and the walk to the room, and change
    // into the room outfit only once inside (state "inRoom"). Leaving
    // normally changes them back into the same uniform look — but a
    // guest who loved the room (satisfaction >= 85, wearsRoomOutfit)
    // keeps the room outfit on all the way out the door. A guest who
    // never gets a room stays in uniform the whole visit. Both looks
    // draw at the same 52px height, face-first.
    if (c.state === "inRoom" || c.wearsRoomOutfit) {
      drawCharacter(ctx, c.pref, sx, sy - bob, 52, {
        frame: c.moving && Math.floor(tick / 3) % 2 === 1 ? 1 : 0,
        facing: c.facing,
      });
    } else {
      drawUniformCharacter(ctx, c.uniform, sx, sy - bob, 52, {
        facing: c.facing,
      });
    }
    // Occupant activity pill above her head (screen-constant size,
    // so it stays a small tag at 3x instead of covering her face).
    // Compact shows it zoomed in; detail a little earlier; hidden never.
    const showActivity =
      c.state === "inRoom" &&
      c.activity &&
      labelMode !== "hidden" &&
      cam.scale >= (labelMode === "detail" ? 1.2 : 1.5);
    if (showActivity && c.activity) {
      const rect = pillRect(ctx, unit, sx, sy - 54 - bob - 18 * unit, c.activity, 10.5);
      drawPill(ctx, rect, c.activity, "#f3e9dc", "rgba(232,194,104,0.85)");
    } else if ((c.state !== "leaving" && c.state !== "toExit") || c.happy === null) {
      // Preference bubble: screen-constant 22px tag beside her head,
      // not a box that grows with the zoom and swallows the guest.
      const bs = 22 * unit;
      const bx = sx + 8 * unit;
      const by = sy - 52 - bob - bs + 6 * unit;
      ctx.beginPath();
      ctx.roundRect(bx, by, bs, bs, 5 * unit);
      ctx.fillStyle = "rgba(23,23,42,0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(138,138,192,0.9)";
      ctx.lineWidth = Math.max(0.35, unit);
      ctx.stroke();
      const glyph = GLYPHS[c.pref];
      drawBitmap(
        ctx, glyph.rows, glyph.palette,
        bx + bs / 2, by + bs * 0.92, (bs * 0.8) / 16, false, true,
      );
    }
    if (c.state === "waiting" || c.state === "checkin") {
      ctx.font = `bold ${12 * unit}px sans-serif`;
      ctx.fillStyle = pulse ? "#d4a94e" : "#f3e9dc";
      ctx.textAlign = "center";
      ctx.fillText("…", sx - 14 * unit, sy - 40);
    }
    if (c.happy === true) {
      const k = unit;
      ctx.fillStyle = "#e85a7a";
      const hx = sx - 16 * k;
      const hy = sy - 46 - bob;
      ctx.fillRect(hx, hy, 3.5 * k, 3.5 * k);
      ctx.fillRect(hx + 5.5 * k, hy, 3.5 * k, 3.5 * k);
      ctx.fillRect(hx, hy + 3.5 * k, 9 * k, 3.5 * k);
      ctx.fillRect(hx + 2 * k, hy + 7 * k, 5 * k, 2 * k);
      ctx.fillRect(hx + 3.5 * k, hy + 9 * k, 2 * k, 2 * k);
      ctx.fillStyle = "#ffb3c0";
      ctx.fillRect(hx + k, hy + k, 1.5 * k, 1.5 * k);
    } else if (c.happy === false) {
      ctx.font = `bold ${13 * unit}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#171014";
      ctx.fillText("!", sx - 13 * unit + 0.5 * unit, sy - 34 + 0.5 * unit);
      ctx.fillStyle = "#8ab8d8";
      ctx.fillText("!", sx - 13 * unit, sy - 34);
    }
  }

  // ambient: drifting dust sparkles + soft vignette
  for (let i = 0; i < 26; i++) {
    const dx = (hash(i, 53, 1) % 380) + 10 + Math.sin((tick + i * 17) / 26) * 3;
    const dy = 26 + (hash(i, 59, 2) % 205) + Math.cos((tick + i * 11) / 30) * 2.4;
    const tw = (tick + i * 7) % 24;
    if (tw < 14) {
      ctx.fillStyle = i % 3 ? "rgba(255,233,168,0.5)" : "rgba(217,200,255,0.5)";
      ctx.fillRect(dx, dy, 1.1, 1.1);
      if (tw < 4) sparklePx(ctx, dx + 0.5, dy + 0.5, "rgba(255,243,208,0.75)", 1.2);
    }
  }
  {
    // Vignette in screen space, so a zoomed-in corner is not
    // darkened just for being far from the world centre.
    ctx.save();
    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    const grad = ctx.createRadialGradient(200, 132, 120, 200, 132, 300);
    grad.addColorStop(0, "rgba(5,5,16,0)");
    grad.addColorStop(1, "rgba(5,5,16,0.42)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  // popups: screen-constant tags, readable at any zoom
  for (const p of popups) {
    const [sx, sy] = project(p.x, p.y);
    const yy = sy - 58 - p.age * 14;
    const rect = pillRect(ctx, unit, sx, yy, p.text, 12);
    drawPill(ctx, rect, p.text, p.color, "rgba(212,169,78,0.65)");
  }
}

// ---------- large room interior preview (room detail panel) ----------
//
// One isometric pixel-art interior per room type, richer at each level:
// Lv1 plain walls + main furniture; Lv2 sconces, posters, extra props and
// a pendant light; Lv3 chandelier, gold trim, grand props (queen herself
// in the VIP room). Logical 360x236, drawn at 2x backing like the board.

export const PREVIEW_W = 360;
export const PREVIEW_H = 236;

type Pt = [number, number];
const lerpPt = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

export function drawRoomPreview(
  ctx: CanvasRenderingContext2D,
  type: RoomType,
  level: RoomLevel,
  equipmentCount: number,
  clean: number,
) {
  const def = ROOM_DEFS[type];
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const sparkle = (x: number, y: number, c = "#e8c268", s = 1) => {
    R(x, y, 2 * s, 2 * s, c);
    R(x + 0.5 * s, y - 2.5 * s, s, 7 * s, c);
    R(x - 2.5 * s, y + 0.5 * s, 7 * s, s, c);
  };

  // backdrop
  R(0, 0, PREVIEW_W, PREVIEW_H, "#141422");
  for (let i = 0; i < 40; i++) {
    R(hash(i, level, 11) % PREVIEW_W, hash(i, 3, 12) % 40, 1.5, 1.5, i % 4 ? "#4a343c" : "#8a6a3a");
  }

  // room shell geometry
  const backB: Pt = [180, 84];
  const leftB: Pt = [44, 152];
  const rightB: Pt = [316, 152];
  const frontB: Pt = [180, 220];
  const wallH = 72;
  const backT: Pt = [180, backB[1] - wallH];
  const leftT: Pt = [44, leftB[1] - wallH];
  const rightT: Pt = [316, rightB[1] - wallH];
  const lift = (level - 1) * 10;
  const wallC = shade(def.wall, lift + 18);
  const wallD = shade(def.wallDark, lift + 14);
  const floorC = shade(def.floor, lift + 8);
  const floorA = shade(def.floorAlt, lift + 4);

  // walls
  poly(ctx, [leftB, backB, backT, leftT], wallD);
  poly(ctx, [backB, rightB, rightT, backT], wallC);
  // wall panel stripes + wainscot
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const lb = lerpPt(leftB, backB, t);
    const lt = lerpPt(leftT, backT, t);
    line(ctx, lb[0], lb[1] - 2, lt[0], lt[1] + 2, "rgba(255,235,200,0.12)");
    const rb = lerpPt(backB, rightB, t);
    const rt = lerpPt(backT, rightT, t);
    line(ctx, rb[0], rb[1] - 2, rt[0], rt[1] + 2, "rgba(255,235,200,0.10)");
  }
  const wainsL0 = lerpPt(leftB, leftT, 0.22);
  const wainsL1 = lerpPt(backB, backT, 0.22);
  const wainsR1 = lerpPt(rightB, rightT, 0.22);
  line(ctx, wainsL0[0], wainsL0[1], wainsL1[0], wainsL1[1], "rgba(0,0,0,0.4)", 1.5);
  line(ctx, wainsL1[0], wainsL1[1], wainsR1[0], wainsR1[1], "rgba(0,0,0,0.35)", 1.5);
  // gold top trim (double at Lv3)
  line(ctx, leftT[0], leftT[1], backT[0], backT[1], def.trim, 2);
  line(ctx, backT[0], backT[1], rightT[0], rightT[1], def.trim, 2);
  if (level >= 3) {
    line(ctx, leftT[0], leftT[1] + 5, backT[0], backT[1] + 5, def.trim, 1);
    line(ctx, backT[0], backT[1] + 5, rightT[0], rightT[1] + 5, def.trim, 1);
  }
  R(backT[0] - 2, backT[1] - 5, 4, 5, def.trim);

  // wall quad helper: side "L"|"R", u along wall from back corner, v down from top
  const wallPt = (side: "L" | "R", u: number, v: number): Pt => {
    const top = side === "L" ? lerpPt(backT, leftT, u) : lerpPt(backT, rightT, u);
    const bot = side === "L" ? lerpPt(backB, leftB, u) : lerpPt(backB, rightB, u);
    return lerpPt(top, bot, v);
  };
  const wallQuad = (
    side: "L" | "R",
    u0: number, u1: number, v0: number, v1: number,
    fill: string,
  ) => {
    poly(ctx, [wallPt(side, u0, v0), wallPt(side, u1, v0), wallPt(side, u1, v1), wallPt(side, u0, v1)], fill);
  };

  // inset wall panels
  for (const side of ["L", "R"] as const) {
    for (let i = 0; i < 3; i++) {
      wallQuad(side, 0.06 + i * 0.31, 0.3 + i * 0.31, 0.14, 0.66, "rgba(255,235,200,0.05)");
      wallQuad(side, 0.08 + i * 0.31, 0.28 + i * 0.31, 0.18, 0.62, "rgba(0,0,0,0.10)");
    }
  }

  // floor with iso planks
  poly(ctx, [backB, rightB, frontB, leftB], floorC);
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const a = lerpPt(leftB, backB, t);
    const b = lerpPt(frontB, rightB, t);
    line(ctx, a[0], a[1], b[0], b[1], "rgba(0,0,0,0.22)");
    const c = lerpPt(backB, rightB, t);
    const d = lerpPt(leftB, frontB, t);
    line(ctx, c[0], c[1], d[0], d[1], "rgba(0,0,0,0.22)");
  }
  // checker inlay diamonds
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      if ((gx + gy) % 2) continue;
      const u = (gx + 0.5) / 4;
      const v = (gy + 0.5) / 4;
      const top = lerpPt(backB, rightB, u);
      const bot = lerpPt(leftB, frontB, u);
      const c = lerpPt(top, bot, v);
      diamond(ctx, c[0], c[1], 30, 15);
      ctx.fillStyle = floorA;
      ctx.fill();
    }
  }
  // rug
  diamond(ctx, 180, 172, level >= 3 ? 212 : 182, level >= 3 ? 82 : 68);
  ctx.fillStyle = type === "vip" ? "#8e1224" : shade(def.floor, 26);
  ctx.fill();
  diamond(ctx, 180, 172, level >= 3 ? 212 : 182, level >= 3 ? 82 : 68);
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  diamond(ctx, 180, 172, 118, 46);
  ctx.strokeStyle = "rgba(232,194,104,0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
  if (level >= 3) {
    for (const [dx, dy] of [[-56, 0], [56, 0], [0, -20], [0, 20]] as const) {
      diamond(ctx, 180 + dx, 172 + dy, 14, 7);
      ctx.fillStyle = def.trim;
      ctx.fill();
    }
  }

  // posters / framed art (Lv2+ one, Lv3 two grand frames)
  const poster = (side: "L" | "R", u: number, glyph: RoomType) => {
    wallQuad(side, u, u + 0.24, 0.16, 0.58, "#171014");
    wallQuad(side, u + 0.02, u + 0.22, 0.2, 0.54, def.trim);
    wallQuad(side, u + 0.04, u + 0.2, 0.24, 0.5, "#241a1e");
    const c = wallPt(side, u + 0.12, 0.37);
    const g = GLYPHS[glyph];
    drawBitmap(ctx, g.rows, g.palette, c[0], c[1] + 13, 1.6);
  };
  poster("L", 0.08, type);
  if (level >= 3) poster("R", 0.68, type);

  // sconce lights
  const sconce = (side: "L" | "R", u: number) => {
    const p = wallPt(side, u, 0.3);
    R(p[0] - 7, p[1] - 7, 14, 14, "rgba(232,194,104,0.16)");
    R(p[0] - 2, p[1] - 4, 4, 7, "#e8c268");
    R(p[0] - 1, p[1] - 3, 2, 3, "#fff3d0");
    R(p[0] - 3, p[1] + 3, 6, 2, "#8e6a3a");
  };
  sconce("L", 0.52);
  sconce("R", 0.48);
  if (level >= 3) {
    sconce("L", 0.86);
    sconce("R", 0.14);
  }

  // pendant (Lv2) / chandelier (Lv3)
  if (level >= 2) {
    const cy = level >= 3 ? 40 : 30;
    R(179, 0, 2, cy - 8, "#3a2a20");
    const w = level >= 3 ? 64 : 34;
    R(180 - w / 2, cy - 8, w, 3, "#e8c268");
    const bulbs = level >= 3 ? 5 : 3;
    for (let i = 0; i < bulbs; i++) {
      const bx = 180 - w / 2 + (w / (bulbs - 1 || 1)) * i;
      R(bx - 5, cy - 14, 10, 10, "rgba(232,194,104,0.18)");
      R(bx - 2, cy - 13, 4, 6, "#fff3d0");
      if (level >= 3) R(bx - 1, cy - 4, 2, 7, "#d9c8ff");
    }
    if (level >= 3) {
      R(176, cy - 20, 8, 8, "#c1273f");
      R(178, cy - 18, 4, 4, "#ff8a96");
    }
  }

  // ---- per-type props ----
  const heel = (x: number, y: number, c: string, s = 1) => {
    R(x, y, 14 * s, 3 * s, c);
    R(x + 1 * s, y - 4 * s, 5 * s, 4 * s, c);
    R(x + 11 * s, y + 3 * s, 2.5 * s, 6 * s, c);
    R(x + 2 * s, y - 3 * s, 2 * s, 1.5 * s, "#ffb3c0");
  };
  const stockingPair = (x: number, y: number, s = 1) => {
    for (const dx of [0, 9 * s]) {
      R(x + dx, y, 7 * s, 3 * s, "#c1273f");
      R(x + dx, y + 3 * s, 6 * s, 22 * s, "#241f2b");
      R(x + dx + 1 * s, y + 3 * s, 1.5 * s, 22 * s, "#554a66");
      R(x + dx, y + 25 * s, 9 * s, 3.5 * s, "#241f2b");
    }
  };
  const candelabra = (x: number, y: number) => {
    R(x - 1, y - 34, 2, 34, "#e8c268");
    R(x - 9, y - 40, 18, 2, "#e8c268");
    for (const dx of [-8, 0, 8]) {
      R(x + dx - 1.5, y - 48, 3, 8, "#f3e9dc");
      R(x + dx - 1, y - 52, 2, 4, "#ffb84e");
    }
    R(x - 6, y - 2, 12, 3, "#8e6a3a");
  };

  if (type === "stocking") {
    // left rack with hanging stockings
    R(50, 92, 4, 78, "#e8c268");
    R(50, 92, 70, 4, "#e8c268");
    R(116, 92, 4, 78, "#e8c268");
    stockingPair(58, 100, 1.35);
    stockingPair(88, 100, 1.35);
    if (level >= 2) stockingPair(73, 144, 1.05);
    // right heel shelves
    const rows = level; // 1..3 shelves
    for (let i = 0; i < rows; i++) {
      const sy = 110 + i * 30;
      R(242, sy + 14, 72, 4, "#8e6a3a");
      heel(246, sy, "#e03a52", 1.5);
      heel(270, sy, "#26202a", 1.5);
      heel(294, sy, i % 2 ? "#e8c268" : "#8e1224", 1.5);
    }
    if (level >= 3) {
      wallQuad("R", 0.3, 0.52, 0.14, 0.62, "#d9e6ee");
      wallQuad("R", 0.32, 0.5, 0.18, 0.58, "#aebfd0");
      const p = wallPt("R", 0.41, 0.4);
      heel(p[0] - 8, p[1], "#e03a52", 1.1);
    }
  } else if (type === "latex") {
    // left wardrobe with hanging suits
    wallQuad("L", 0.55, 0.92, 0.3, 0.98, "#241a2e");
    wallQuad("L", 0.58, 0.89, 0.34, 0.94, "#372a52");
    for (let i = 0; i < 3; i++) {
      const p = wallPt("L", 0.64 + i * 0.1, 0.42);
      R(p[0] - 6, p[1], 12, 42, i === 1 ? "#8e2438" : "#6a3fa0");
      R(p[0] - 4, p[1] + 2, 2.5, 38, "#d9c8ff");
    }
    // right polish bench + bottles
    poly(ctx, [[252, 150], [306, 132], [316, 142], [262, 160]], "#4a3670");
    poly(ctx, [[262, 160], [316, 142], [316, 154], [262, 172]], "#382a56");
    for (let i = 0; i < 2 + level; i++) {
      const bx = 262 + i * 13;
      R(bx, 132 - (i % 2) * 4, 6, 12, i % 2 ? "#b18cff" : "#e8c268");
      R(bx + 1.5, 128 - (i % 2) * 4, 3, 4, "#171014");
    }
    if (level >= 3) {
      // neon sign
      wallQuad("R", 0.36, 0.66, 0.16, 0.34, "#1c1026");
      const p = wallPt("R", 0.51, 0.25);
      R(p[0] - 22, p[1] - 2, 44, 3, "#ff5a8a");
      R(p[0] - 14, p[1] + 3, 28, 2, "#b18cff");
      sparkle(p[0] + 26, p[1] - 6, "#ff8ab0");
    }
  } else if (type === "vip") {
    // VIP: red curtains on both walls
    for (const side of ["L", "R"] as const) {
      const u0 = side === "L" ? 0.78 : 0.02;
      wallQuad(side, u0, u0 + 0.2, 0.02, 0.92, "#6e0e20");
      for (let i = 0; i < 4; i++) {
        const a = wallPt(side, u0 + 0.03 + i * 0.045, 0.04);
        const b = wallPt(side, u0 + 0.03 + i * 0.045, 0.9);
        line(ctx, a[0], a[1], b[0], b[1], i % 2 ? "rgba(0,0,0,0.35)" : "rgba(255,180,170,0.18)", 2);
      }
      const tie = wallPt(side, u0 + 0.1, 0.55);
      R(tie[0] - 6, tie[1], 12, 3, "#e8c268");
    }
    if (level >= 2) {
      candelabra(86, 178);
      candelabra(274, 178);
      // champagne table
      diamond(ctx, 272, 196, 44, 20);
      ctx.fillStyle = "#3a2a32";
      ctx.fill();
      R(270, 196, 4, 14, "#8e6a3a");
      for (let i = 0; i < 3; i++) {
        R(258 + i * 11, 182 - i * 3, 5, 9, "#e8c268");
        R(259 + i * 11, 180 - i * 3, 3, 3, "#fff3d0");
      }
    }
    if (level >= 3) {
      // gold pillars
      for (const px of [52, 300]) {
        R(px, 74, 8, 92, "#8e6a3a");
        R(px + 2, 74, 3, 92, "#e8c268");
        R(px - 2, 68, 12, 7, "#e8c268");
        R(px - 2, 164, 12, 7, "#e8c268");
      }
    }
  } else {
    // Added types: framed equipment illustrations as wall/floor props,
    // one more appearing at each level so the room visibly enriches.
    const panel = (equipId: string, x: number, y: number, w: number) => {
      const img = loadArt(EQUIP_ART_SRC[equipId] ?? "");
      R(x - 2, y - 2, w + 4, w + 4, "rgba(0,0,0,0.45)");
      R(x, y, w, w, "#23233a");
      if (img) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, x, y, w, w);
        ctx.restore();
        ctx.imageSmoothingEnabled = false;
      }
      ctx.strokeStyle = def.trim;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, w - 1);
    };
    const ids = def.equipment.map((e) => e.id);
    if (ids[0]) panel(ids[0], 52, 96, 62);
    if (ids[1]) panel(ids[1], 246, 96, 62);
    if (level >= 2 && ids[2]) panel(ids[2], 246, 164, 46);
    if (level >= 3 && ids[0]) panel(ids[0], 66, 164, 46);
    if (level >= 2) {
      candelabra(128, 196);
      candelabra(232, 196);
    }
  }

  // main furniture, bigger at higher levels
  const furn = FURNITURE[type];
  const scale = 3.3 + (level - 1) * 0.45;
  const mainX = type === "vip" && level >= 3 ? 148 : 180;
  shadow(ctx, mainX, 210);
  drawBitmap(ctx, furn.rows, furn.palette, mainX, 212, scale, false, true);
  if (type === "latex" && level >= 2) {
    drawBitmap(ctx, furn.rows, furn.palette, 252, 206, 2.0, true, true);
  }

  if (type === "vip" && level >= 3) {
    // 明日香女王大人 herself, standing by her throne
    shadow(ctx, 244, 210);
    drawBitmap(ctx, QUEEN_SPRITE, QUEEN_PALETTE, 244, 212, 2.5, false, true);
  }

  // front bench (iso block)
  const bx = 88;
  const by = 206;
  diamond(ctx, bx, by - 8, 64, 28);
  ctx.fillStyle = def.trim;
  ctx.fill();
  diamond(ctx, bx, by - 8, 46, 20);
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 1;
  ctx.stroke();
  poly(ctx, [[bx - 32, by - 8], [bx, by + 6], [bx, by + 14], [bx - 32, by]], def.wallDark);
  poly(ctx, [[bx, by + 6], [bx + 32, by - 8], [bx + 32, by], [bx, by + 14]], def.wall);

  // installed-equipment sparkles + level stars
  for (let i = 0; i < equipmentCount; i++) {
    sparkle(146 + i * 34, 96 - (i % 2) * 10, "#e8c268", 1.1);
  }
  for (let i = 0; i < level; i++) {
    const sx = 14 + i * 16;
    R(sx, 12, 8, 8, "#e8c268");
    R(sx + 3, 8, 2, 16, "#e8c268");
    R(sx - 4, 15, 16, 2, "#e8c268");
  }

  // dust when dirty
  if (clean < 60) {
    const n = clean < 35 ? 26 : 12;
    for (let i = 0; i < n; i++) {
      const dx = 70 + (hash(i, 31, 5) % 220);
      const dy = 150 + (hash(i, 37, 6) % 58);
      R(dx, dy, 3, 2, "rgba(160,150,140,0.55)");
    }
    if (clean < 35) {
      line(ctx, 46, 80, 76, 104, "rgba(220,220,220,0.5)");
      line(ctx, 46, 96, 70, 80, "rgba(220,220,220,0.4)");
      line(ctx, 58, 80, 58, 100, "rgba(220,220,220,0.4)");
    }
  }

  // frame
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, PREVIEW_W - 2, PREVIEW_H - 2);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(4.5, 4.5, PREVIEW_W - 9, PREVIEW_H - 9);
}
