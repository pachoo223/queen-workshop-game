import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { OneScreen } from "./OneScreen";
import { api } from "./api";
import {
CUSTOMER_NAMES,
DAY_SECONDS,
EVENT_DEFS,
EXPAND_COSTS,
ROOM_CATEGORIES,
ROOM_DEFS,
ROOM_TYPES,
WAGES,
attentionLabel,
clamp,
equipStars,
isMergedRoom,
mergeCapacityBonus,
mergeSatBonus,
normalizeMergedRooms,
roomArea,
roomCapacity,
roomCleanCost,
roomContainsTile,
roomDemolishRefund,
roomH,
roomRefPrice,
roomSatBonus,
roomSizeLabel,
roomSizeTier,
roomStars,
roomTiles,
roomUpgradeCost,
roomW,
sameTypeClusterIds,
splitMergedRoom,
initialGame,
isReceptionTile,
judgeCustomEvent,
normalizeCustomEventText,
isUnlocked,
newId,
parseGame,
pickCustomerPref,
pickRandomEvent,
scheduleEventDay,
saveDeletedRoomRefund,
saveHasReceptionConflict,
saveMergeSummary,
timeLabel,
type EventChoice,
type EventJudgement,
type GameState,
type RandomEventDef,
type Room,
type RoomCategory,
type RoomType,
} from "./gameData";
import queenArt from "./assets/char-queen.webp";
import cleanerArt from "./assets/charart-cleaner.webp";
import receptionistArt from "./assets/charart-receptionist.webp";
import keyArt from "./assets/icon-key.webp";
import ledgerArt from "./assets/icon-ledger.webp";
import crownArt from "./assets/icon-crown.webp";
import deedArt from "./assets/icon-deed.webp";
import { EQUIP_ART_SRC, ROOM_ART_SRC, roomArtSrc } from "./art";
import {
CHARACTER_NATIVE_FACING,
drawCharacter,
drawStaffCharacter,
type StaffRole,
} from "./characters";
import { CHARACTER_ART, POSE_ART, UNIFORM_LOOKS } from "./charArt";
import {
BACKING_H,
BACKING_W,
CANVAS_H,
CANVAS_W,
drawBoard,
unproject,
type CustomerView,
type LabelMode,
type Popup,
} from "./pixel";

/** High-detail pixel-art illustrations (dark slate ornate-card style). */
const ROOM_ART: Record<RoomType, { src: string; en: string }> =
  Object.fromEntries(
    ROOM_TYPES.map((t) => [t, { src: ROOM_ART_SRC[t], en: ROOM_DEFS[t].en }]),
  ) as Record<RoomType, { src: string; en: string }>;
const EQUIP_ART: Record<string, { src: string; en: string }> =
  Object.fromEntries(
    ROOM_TYPES.flatMap((t) =>
      ROOM_DEFS[t].equipment.map((e) => [
        e.id,
        { src: EQUIP_ART_SRC[e.id] ?? "", en: e.en },
      ]),
    ),
  );
/** Short build-card names where the full room name is too long. */
const CARD_NAME: Partial<Record<RoomType, string>> = {
  latex: "乳膠Zentai房",
};

interface Customer extends CustomerView {
  name: string;
  roomId: string | null;
  timer: number;
  patience: number;
  waitSpot: [number, number];
  checkinSpot: [number, number];
  sat: number | null;
  /** In-room wander: next spot inside the room tile + pause there,
   *  so occupants visibly move around inside instead of freezing. */
  roomTarget: [number, number] | null;
  roomPause: number;
}

/** What a guest does inside each room type, rotating while she stays:
 *  five activities per room, each with its own pose illustration
 *  (POSE_ART in charArt.ts, same index). Shown in the room panel
 *  (scene illustration + label + occupant list) and as a label pill
 *  on the map when zoomed in. Equestrian/vacuum pose sheets could
 *  not be generated, so those activities pair the base character
 *  with a distinct activity prop illustration (below) instead of
 *  pretending the same picture is a new pose. */
const ROOM_ACTIVITIES: Record<RoomType, string[]> = {
  standard: ["放低行李", "飲茶休息", "睇書", "自拍", "伸個懶腰"],
  stocking: ["脫高跟鞋", "正在穿高跟鞋", "試穿黑絲", "挑選高跟鞋", "照鏡自拍"],
  corset: ["拉緊束腰帶", "量度腰圍", "整理蕾絲裙", "照鏡", "自拍"],
  leather: ["擦亮皮革裝", "拉拉鏈", "戴手套", "擺姿勢", "自拍"],
  latex: ["擦亮乳膠衣", "拉上拉鏈", "伸展全身", "照鏡", "靜立展示"],
  maid: ["托盤送咖啡", "摺圍裙", "掃地", "行禮迎客", "自拍"],
  bunny: ["托盤送飲品", "整理兔耳", "派牌", "擺姿勢", "自拍"],
  robot: ["充電中", "系統檢測", "舉手校準", "掃描中", "自拍"],
  office: ["打字工作中", "開會簡報", "飲咖啡", "整理文件", "自拍"],
  miko: ["搖鈴淨化", "祈禱", "揮御幣", "整理巫女服", "自拍"],
  // No pose art for these two (generation blocked): activities are
  // the ones whose prop illustration beside her truly matches.
  equestrian: ["整理馬靴", "參觀獎盃", "整理馬鞍", "挑選馬靴", "照鏡整理儀容"],
  vacuum: ["躺入真空床", "整理乳膠床單", "調校真空泵", "檢查全身衣", "整理乳膠衣櫃"],
  vip: ["坐王座", "拎散鞭巡查", "伸手命令", "飲紅酒", "俯視自拍"],
};

/** Activity prop illustrations for the two rooms without pose art:
 *  equipment-art ids shown beside the character, one per activity. */
const ACTIVITY_PROP_ART: Partial<Record<RoomType, string[]>> = {
  equestrian: ["riding-boots", "trophy", "saddle-rack", "boot-wall", "fitting-mirror"],
  vacuum: ["vacuum-bed", "latex-sheet", "vacuum-pump", "zentai-mannequin", "latex-wardrobe"],
};

/**
 * Multi-guest activities unlocked in merged rooms: when two or
 * more guests share a merged room, these join the rotation after
 * the five solo activities (合照 / 時裝騷 / 茶會 and per-type
 * equivalents). They have no dedicated pose art, so the panel
 * shows the room character beside a themed prop illustration,
 * with all occupants together in the scene.
 */
const GROUP_ACTIVITIES: Record<RoomType, string[]> = {
  standard: ["多人合照", "茶會聊天", "行李時裝騷"],
  stocking: ["高跟鞋時裝騷", "黑絲合照", "試鞋茶會"],
  corset: ["蕾絲時裝騷", "束腰合照", "下午茶會"],
  leather: ["皮革時裝騷", "長靴合照", "皮沙發茶會"],
  latex: ["乳膠展示騷", "全身衣合照", "拋光茶會"],
  maid: ["女僕茶會", "多人合照", "咖啡時裝騷"],
  bunny: ["兔女郎舞台騷", "多人合照", "雞尾酒茶會"],
  robot: ["機器人同步舞", "全息合照", "充電茶會"],
  office: ["OL時裝騷", "會議合照", "咖啡茶會"],
  miko: ["巫女祈福會", "多人合照", "燈籠茶會"],
  equestrian: ["馬術時裝騷", "獎盃合照", "馬靴茶會"],
  vacuum: ["設備展示會", "多人合照", "乳膠茶會"],
  vip: ["女王謁見會", "紅毯時裝騷", "香檳茶會"],
};

function activityListFor(type: RoomType, group: boolean): string[] {
  return group
    ? [...ROOM_ACTIVITIES[type], ...GROUP_ACTIVITIES[type]]
    : ROOM_ACTIVITIES[type];
}

function activityIndexFor(
  type: RoomType,
  customerId: string,
  tick: number,
  group = false,
): number {
  const list = activityListFor(type, group);
  let hash = 0;
  for (let i = 0; i < customerId.length; i++) hash += customerId.charCodeAt(i) * (i + 3);
  // Rotate every ~3.5 seconds; per-guest offset so roommates differ.
  const index = Math.floor(tick / 35) + hash;
  return ((index % list.length) + list.length) % list.length;
}

function activityFor(
  type: RoomType,
  customerId: string,
  tick: number,
  group = false,
): string {
  return activityListFor(type, group)[activityIndexFor(type, customerId, tick, group)] ?? "";
}

/** True when a room currently hosts a multi-guest activity:
 *  merged footprint with at least two guests inside. */
function isGroupActivityRoom(
  room: Room | undefined,
  customers: { roomId: string | null; state: string }[],
): boolean {
  if (!room || !isMergedRoom(room)) return false;
  return (
    customers.filter((c) => c.roomId === room.id && c.state === "inRoom").length >= 2
  );
}

/** Map camera: screenLogical = world * scale + (tx, ty). */
interface MapView {
  scale: number;
  tx: number;
  ty: number;
}
const MAP_VIEW_HOME: MapView = { scale: 1, tx: 0, ty: 0 };

/** Scale 1x-3x; pan clamped so the world always covers the viewport
 *  (the map can never be dragged away and lost). */
function clampMapView(view: MapView): MapView {
  const scale = clamp(view.scale, 1, 3);
  if (scale <= 1.001) return { ...MAP_VIEW_HOME };
  return {
    scale,
    tx: clamp(view.tx, CANVAS_W - CANVAS_W * scale, 0),
    ty: clamp(view.ty, CANVAS_H - CANVAS_H * scale, 0),
  };
}

/** Zoom to newScale keeping the world point under (lx, ly) — logical
 *  canvas coordinates — pinned under that same screen point. */
function zoomMapViewAt(view: MapView, lx: number, ly: number, newScale: number): MapView {
  const scale = clamp(newScale, 1, 3);
  const wx = (lx - view.tx) / view.scale;
  const wy = (ly - view.ty) / view.scale;
  return clampMapView({ scale, tx: lx - wx * scale, ty: ly - wy * scale });
}

interface Sim {
  game: GameState;
  customers: Customer[];
  spawnIn: number;
  log: string;
  tick: number;
  popups: Popup[];
  cleanerPos: [number, number];
  /** Screen-space facing: +1 walking right, -1 walking left. */
  cleanerFacing: 1 | -1;
}

/**
 * Reception room （接待房） flow: the entrance door is in the LEFT wall
 * (x = 0) beside the fixed reception tiles (0,4)-(0,5). New guests
 * come through that door, check in at the desk, then walk to their
 * room; with no matching space they wait on the reception seats, and
 * everyone leaves back through reception and the left-wall door.
 */
const ENTRANCE: [number, number] = [-0.45, 5.5];
const RECEPTION_DOOR: [number, number] = [0.55, 5.5];
const CHECKIN_SPOTS: [number, number][] = [
  [0.62, 5.05],
  [0.62, 5.45],
  [0.62, 5.8],
  [0.3, 5.25],
  [0.3, 5.65],
];
const WAIT_SPOTS: [number, number][] = [
  [0.35, 4.85],
  [0.72, 4.8],
  [0.35, 5.85],
  [0.75, 5.85],
  [0.55, 5.35],
];

function freshSim(game: GameState = initialGame()): Sim {
  return {
    game,
    customers: [],
    spawnIn: 1.6,
    log: "工房開門喇，客人就快到。",
    tick: 0,
    popups: [],
    cleanerPos: [5.4, 4.4],
    cleanerFacing: 1,
  };
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const moneyFmt = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

function occupancy(customers: Customer[], roomId: string): number {
  return customers.filter(
    (c) =>
      c.roomId === roomId &&
      (c.state === "toReception" ||
        c.state === "checkin" ||
        c.state === "toRoom" ||
        c.state === "inRoom"),
  ).length;
}

function findRoom(game: GameState, customers: Customer[], pref: RoomType): Room | null {
  const score = (r: Room) =>
    r.clean + r.equipment.length * 9 + (r.level - 1) * 14 + roomArea(r) * 4;
  const candidates = game.rooms
    .filter((r) => r.type === pref && occupancy(customers, r.id) < roomCapacity(r))
    .sort((a, b) => score(b) - score(a));
  return candidates[0] ?? null;
}

/**
 * The slot-th standing spot inside a room's footprint, spread over
 * the whole rectangle so merged-room guests use the full space.
 */
function roomSpot(room: Room, slot: number): [number, number] {
  const w = roomW(room);
  const h = roomH(room);
  const cap = Math.max(1, roomCapacity(room));
  const cols = clamp(Math.round(Math.sqrt(cap * (w / h))), 1, w * 3);
  const rows = Math.max(1, Math.ceil(cap / cols));
  const col = slot % cols;
  const row = Math.floor(slot / cols) % rows;
  return [
    room.x + ((col + 0.5) / cols) * w,
    room.y + ((row + 0.68) / rows) * h,
  ];
}

function moveToward(c: Customer, tx: number, ty: number, speed: number, dt: number): boolean {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const dist = Math.hypot(dx, dy);
  c.moving = dist > 0.03;
  // Screen-space horizontal direction: project() maps grid (x, y) to
  // screenX = OX + (x - y) * TILE_W/2, so moving right on screen is
  // dx - dy > 0. drawCharacter mirrors each sprite against its own
  // native facing, so nobody walks backwards.
  if (Math.abs(dx - dy) > 0.02) c.facing = dx - dy > 0 ? 1 : -1;
  if (dist <= speed * dt || dist < 0.03) {
    c.x = tx;
    c.y = ty;
    c.moving = false;
    return true;
  }
  c.x += (dx / dist) * speed * dt;
  c.y += (dy / dist) * speed * dt;
  return false;
}

/** Satisfaction at/above which a guest loved the room enough to
 *  leave still wearing the room outfit instead of changing back
 *  into her arrival uniform. Deliberately above the 心滿意足 line
 *  (78): only the truly delighted few trigger it, not everyone. */
const LOVED_ROOM_SAT = 85;

function repDeltaForSat(sat: number): number {
  if (sat >= 78) return 1.2;
  if (sat >= 60) return 0.6;
  if (sat >= 45) return 0.2;
  if (sat < 35) return -1.2;
  return -0.3;
}

/** One arriving guest in a random uniform look, entering screen-right. */
function makeCustomer(game: GameState, customers: Customer[]): Customer {
  const pref: RoomType = pickCustomerPref(game.rooms, game.reputation);
  const room = findRoom(game, customers, pref);
  const waitingCount = customers.filter(
    (c) => c.state === "waiting" || c.state === "toWait",
  ).length;
  const queueCount = customers.filter(
    (c) => c.state === "toReception" || c.state === "checkin",
  ).length;
  return {
    id: newId("cust"),
    name: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)] ?? "客人",
    pref,
    uniform:
      UNIFORM_LOOKS[Math.floor(Math.random() * UNIFORM_LOOKS.length)] ?? "classic",
    wearsRoomOutfit: false,
    x: ENTRANCE[0] - (queueCount % 3) * 0.14,
    y: ENTRANCE[1] + (queueCount % 2) * 0.12,
    state: "toReception",
    roomId: room?.id ?? null,
    timer: 0,
    patience: 11 + (game.staff.receptionist ? 5 : 0),
    waitSpot: WAIT_SPOTS[waitingCount % WAIT_SPOTS.length] ?? WAIT_SPOTS[0] ?? [0.35, 4.85],
    checkinSpot:
      CHECKIN_SPOTS[queueCount % CHECKIN_SPOTS.length] ?? CHECKIN_SPOTS[0] ?? [0.62, 5.05],
    sat: null,
    roomTarget: null,
    roomPause: 0,
    hair: Math.floor(Math.random() * 8),
    cloth: Math.floor(Math.random() * 8),
    happy: null,
    moving: true,
    facing: 1,
  };
}

function spawnGuests(game: GameState, customers: Customer[], count: number): Customer[] {
  const next = [...customers];
  for (let i = 0; i < count; i++) next.push(makeCustomer(game, next));
  return next;
}

/** Apply a random-event choice to a cloned game; returns updated sim pieces. */
function applyEventChoice(
  game: GameState,
  customers: Customer[],
  spawnIn: number,
  choice: EventChoice,
): { customers: Customer[]; spawnIn: number; log: string } {
  const fx = choice.effect;
  let log = choice.result;
  let nextCustomers = customers;
  let nextSpawnIn = spawnIn;
  if (fx.money) {
    game.money += fx.money;
    game.dayStats.eventNet = (game.dayStats.eventNet ?? 0) + fx.money;
  }
  if (fx.rep) game.reputation = clamp(game.reputation + fx.rep, 0, 100);
  if (fx.attention) game.attention = clamp(game.attention + fx.attention, 0, 100);
  if (fx.cleanAll) {
    for (const r of game.rooms) r.clean = clamp(r.clean + fx.cleanAll, 0, 100);
  }
  if (fx.cleanType) {
    const targets = game.rooms.filter((r) => r.type === fx.cleanType?.type);
    for (const r of targets.length > 0 ? targets : game.rooms) {
      r.clean = clamp(r.clean + fx.cleanType.amount, 0, 100);
    }
  }
  if (fx.grantEquipmentType) {
    const type = fx.grantEquipmentType;
    let best: { room: Room; equipId: string; equipName: string; cost: number } | null = null;
    for (const room of game.rooms.filter((r) => r.type === type)) {
      for (const equip of ROOM_DEFS[type].equipment) {
        if (!room.equipment.includes(equip.id) && (!best || equip.cost < best.cost)) {
          best = { room, equipId: equip.id, equipName: equip.name, cost: equip.cost };
        }
      }
    }
    if (best) {
      best.room.equipment = [...best.room.equipment, best.equipId];
      log += ` ${ROOM_DEFS[type].name}免費加裝咗${best.equipName}。`;
    } else {
      game.money += 250;
      game.dayStats.eventNet = (game.dayStats.eventNet ?? 0) + 250;
      log += " 供應商俾咗 $250 補貼代替裝備。";
    }
  }
  if (fx.spawnGuests) {
    nextCustomers = spawnGuests(game, nextCustomers, fx.spawnGuests);
    log += ` ${fx.spawnGuests} 位客人即刻由入口入嚟。`;
  }
  if (fx.spawnDelay) nextSpawnIn += fx.spawnDelay;
  return { customers: nextCustomers, spawnIn: nextSpawnIn, log };
}

/** Normal day-end settlement: wages, history ledger row, ledger phase. */
function settleDay(game: GameState, customers: Customer[]): void {
  for (const c of customers) {
    if (c.state === "inRoom" && c.sat !== null) {
      game.reputation = clamp(game.reputation + repDeltaForSat(c.sat), 0, 100);
    }
  }
  const wages =
    (game.staff.cleaner ? WAGES.cleaner : 0) +
    (game.staff.receptionist ? WAGES.receptionist : 0);
  game.money -= wages;
  const eventNet = game.dayStats.eventNet ?? 0;
  game.history = [
    ...game.history,
    {
      day: game.day,
      income: game.dayStats.income,
      wages,
      fines: game.dayStats.fines,
      served: game.dayStats.served,
      lost: game.dayStats.lost,
      repChange: Math.round((game.reputation - game.dayStats.repStart) * 10) / 10,
      eventNet,
      net: game.dayStats.income - wages - game.dayStats.fines + eventNet,
    },
  ];
  game.phase = "ledger";
  game.pendingEventId = null;
}

/** Start the next day after settlement; returns the log line. */
function advanceDay(game: GameState): string {
  game.day += 1;
  game.progress = 0;
  game.phase = "open";
  game.attention = Math.max(0, game.attention - 12);
  for (const r of game.rooms) {
    r.clean = clamp(r.clean - 10, 0, 100);
    r.todayIncome = 0;
  }
  game.dayStats = {
    income: 0, fines: 0, served: 0, lost: 0,
    repStart: game.reputation, eventNet: 0,
  };
  game.pendingEventId = null;
  game.eventsToday = 0;
  const schedule = scheduleEventDay();
  game.eventQuotaToday = schedule.quota;
  game.nextEventAt = schedule.nextAt;
  let log = `第 ${game.day} 天開門。`;
  if (game.day % 3 === 0) {
    const avgClean = game.rooms.length
      ? game.rooms.reduce((sum, r) => sum + r.clean, 0) / game.rooms.length
      : 100;
    if (avgClean >= 70 && game.reputation >= 50) {
      game.money += 500;
      game.reputation = clamp(game.reputation + 3, 0, 100);
      game.inspection = {
        day: game.day,
        title: "女王巡視",
        line: "哼，做得唔錯吖，nico。間店乾淨企理，客人又滿意。主人獎你 $500，繼續保持，唔准驕傲。",
        amount: 500,
        repDelta: 3,
      };
    } else if (avgClean < 45) {
      game.money -= 300;
      game.reputation = clamp(game.reputation - 3, 0, 100);
      game.inspection = {
        day: game.day,
        title: "女王巡視",
        line: "nico！間店污糟到咁，點見人？主人扣你 $300 清潔費，即刻打掃，唔准偷懶。",
        amount: -300,
        repDelta: -3,
      };
    } else {
      game.money += 100;
      game.inspection = {
        day: game.day,
        title: "女王巡視",
        line: "唔……勉勉強強啦，nico。主人俾 $100 你飲茶，之後要再做好啲，聽到未？",
        amount: 100,
        repDelta: 0,
      };
    }
    log = "明日香女王大人嚟巡視喇。";
  }
  return log;
}

function tickSim(prev: Sim, dt: number): Sim {
  const game: GameState = structuredClone(prev.game);
  let customers: Customer[] = prev.customers.map((c) => ({ ...c }));
  const popups: Popup[] = prev.popups
    .map((p) => ({ ...p, age: p.age + dt }))
    .filter((p) => p.age < 1.6);
  let log = prev.log;
  let spawnIn = prev.spawnIn;
  const cleanerPos: [number, number] = [...prev.cleanerPos];
  let cleanerFacing: 1 | -1 = prev.cleanerFacing;

  if (game.phase === "ledger" || game.inspection || game.pendingEventId) {
    return { ...prev, tick: prev.tick + 1 };
  }

  game.progress = clamp(game.progress + dt / DAY_SECONDS, 0, 1);

  // Random events: 1-2 per day at scheduled progress points. The
  // modal pauses time (early return above) until the player picks a
  // choice. Move mode never ticks, and the ledger phase returns
  // above, so events cannot interrupt either.
  if (
    game.eventsToday < game.eventQuotaToday &&
    game.progress >= game.nextEventAt &&
    game.progress < 0.93
  ) {
    const event = pickRandomEvent(game.rooms, game.lastEventId);
    game.pendingEventId = event.id;
    game.lastEventId = event.id;
    game.eventsToday += 1;
    return {
      game, customers, spawnIn,
      log: `事件：${event.title}——要你做決定。`,
      tick: prev.tick + 1, popups, cleanerPos, cleanerFacing,
    };
  }

  // 鄰里注意: each room type draws attention at its own rate (ordinary
  // rooms barely register, vacuum/VIP draw the most); the receptionist
  // keeps things discreet.
  let attentionGain = 0;
  // A merged room draws attention per footprint tile, slightly
  // discounted (one grand salon is a touch more discreet than the
  // separate rooms it replaced).
  for (const r of game.rooms)
    attentionGain +=
      ROOM_DEFS[r.type].attention * roomArea(r) * (isMergedRoom(r) ? 0.85 : 1);
  if (game.staff.receptionist) attentionGain *= 0.6;
  game.attention = clamp(game.attention + (attentionGain - 0.02) * dt, 0, 100);

  // cleanliness: slow decay, cleaner works on the dirtiest room
  // (a merged room is cleaned as one, a little slower per tile)
  for (const r of game.rooms) r.clean = clamp(r.clean - dt * 0.025, 0, 100);
  if (game.staff.cleaner && game.rooms.length > 0) {
    const dirtiest = [...game.rooms].sort((a, b) => a.clean - b.clean)[0];
    if (dirtiest) {
      const room = game.rooms.find((r) => r.id === dirtiest.id);
      if (room)
        room.clean = clamp(room.clean + (dt * 1.5) / Math.sqrt(roomArea(room)), 0, 100);
      const tx = dirtiest.x + roomW(dirtiest) - 0.15;
      const ty = dirtiest.y + roomH(dirtiest) - 0.15;
      const dx = tx - cleanerPos[0];
      const dy = ty - cleanerPos[1];
      const dist = Math.hypot(dx, dy);
      // Same screen-space rule as customers: right is dx - dy > 0.
      if (Math.abs(dx - dy) > 0.02) cleanerFacing = dx - dy > 0 ? 1 : -1;
      if (dist > 0.05) {
        const step = Math.min(dist, 1.3 * dt);
        cleanerPos[0] += (dx / dist) * step;
        cleanerPos[1] += (dy / dist) * step;
      }
    }
  }

  // spawn customers
  spawnIn -= dt;
  if (spawnIn <= 0) {
    if (customers.length < 9) {
      const c = makeCustomer(game, customers);
      customers.push(c);
      log = `${c.name} 著住校服由左邊牆入口入嚟，去接待房登記。`;
      const repFactor = 1.3 - game.reputation / 140;
      spawnIn = rand(6.5, 10.5) * repFactor * (game.staff.receptionist ? 0.85 : 1);
    } else {
      spawnIn = 2;
    }
  }

  const walkSpeed = game.staff.receptionist ? 2.3 : 1.7;
  const gone = new Set<string>();

  for (const c of customers) {
    if (c.state === "toReception") {
      if (moveToward(c, c.checkinSpot[0], c.checkinSpot[1], walkSpeed, dt)) {
        c.state = "checkin";
        c.timer = game.staff.receptionist ? 1.0 : 1.9;
        c.moving = false;
        // Face the reception desk (screen-space direction).
        c.facing = 0.5 - c.x - (4.55 - c.y) > 0 ? 1 : -1;
        log = game.staff.receptionist
          ? `${c.name} 喺接待房登記，接待員招呼緊。`
          : `${c.name} 喺接待房自己登記緊。`;
      }
    } else if (c.state === "checkin") {
      c.moving = false;
      c.timer -= dt;
      if (c.timer <= 0) {
        const reserved = game.rooms.find((r) => r.id === c.roomId);
        const room = reserved ?? findRoom(game, customers, c.pref);
        if (room) {
          c.roomId = room.id;
          c.state = "toRoom";
          log = `${c.name} 登記完，前往${ROOM_DEFS[c.pref].name}。`;
        } else {
          c.roomId = null;
          c.state = "toWait";
          log = `${c.name} 想去${ROOM_DEFS[c.pref].name}，喺接待房等位。`;
        }
      }
    } else if (c.state === "toRoom") {
      const room = game.rooms.find((r) => r.id === c.roomId);
      if (!room) {
        c.state = "toWait";
        c.roomId = null;
        continue;
      }
      const slot = customers.filter(
        (o) => o.roomId === room.id && (o.state === "toRoom" || o.state === "inRoom"),
      ).indexOf(c);
      // Entrance spot inside the footprint: guests spread over the
      // whole merged room, not just its top-left tile.
      const spot = roomSpot(room, Math.max(0, slot));
      const tx = spot[0];
      const ty = spot[1];
      if (moveToward(c, tx, ty, walkSpeed, dt)) {
        const def = ROOM_DEFS[room.type];
        const refPrice = roomRefPrice(room);
        if (room.price > refPrice * 1.9 && Math.random() < 0.6) {
          c.state = "toExit";
          c.happy = false;
          c.roomId = null;
          game.dayStats.lost += 1;
          game.totalLost += 1;
          game.reputation = clamp(game.reputation - 1, 0, 100);
          log = `${c.name} 覺得${def.name}太貴，轉身走咗。`;
          popups.push({ x: c.x, y: c.y, text: "太貴喇", color: "#8ab8d8", age: 0 });
          continue;
        }
        const equipSat = def.equipment
          .filter((e) => room.equipment.includes(e.id))
          .reduce((sum, e) => sum + e.sat, 0);
        const sat = clamp(
          55 +
            def.satBase +
            equipSat +
            roomSatBonus(room) +
            (room.clean - 70) * 0.3 -
            Math.max(0, (room.price - refPrice) / refPrice) * 35 +
            game.reputation * 0.05 +
            rand(-5, 5),
          5,
          100,
        );
        c.sat = sat;
        const paid = Math.round(
          room.price * (1 + room.equipment.length * 0.06) * (sat > 82 ? 1.2 : 1),
        );
        game.money += paid;
        room.todayIncome += paid;
        room.totalServed += 1;
        game.dayStats.income += paid;
        game.dayStats.served += 1;
        game.totalServed += 1;
        room.clean = clamp(room.clean - 6, 0, 100);
        c.state = "inRoom";
        c.timer = rand(9, 14);
        c.moving = false;
        c.roomTarget = null;
        c.roomPause = rand(0.8, 1.8);
        popups.push({ x: c.x, y: c.y, text: `+${moneyFmt(paid)}`, color: "#e8c268", age: 0 });
        log = `${c.name} 入咗${def.name}，換上房間嘅衫，俾咗 ${moneyFmt(paid)}。`;
      }
    } else if (c.state === "inRoom") {
      c.timer -= dt;
      // Wander gently between spots inside the room tile (staying
      // within the tile so occupancy/map position stay truthful),
      // pausing at each spot; facing follows the movement.
      const room = game.rooms.find((r) => r.id === c.roomId);
      if (room && c.timer > 0) {
        if (c.roomPause > 0) {
          c.roomPause -= dt;
          c.moving = false;
        } else {
          if (!c.roomTarget) {
            const occupants = customers.filter(
              (o) => o.roomId === room.id && o.state === "inRoom",
            );
            const slot = Math.max(0, occupants.indexOf(c));
            // Wander around her own spot, anywhere inside the
            // (possibly merged) footprint.
            const base = roomSpot(room, slot);
            c.roomTarget = [
              clamp(base[0] + rand(-0.22, 0.22), room.x + 0.24, room.x + roomW(room) - 0.24),
              clamp(base[1] + rand(-0.14, 0.14), room.y + 0.42, room.y + roomH(room) - 0.16),
            ];
          }
          if (moveToward(c, c.roomTarget[0], c.roomTarget[1], 0.38, dt)) {
            c.roomTarget = null;
            c.roomPause = rand(1.4, 3);
          }
        }
      } else {
        c.moving = false;
      }
      if (c.timer <= 0) {
        const sat = c.sat ?? 55;
        c.happy = sat >= 55;
        game.reputation = clamp(game.reputation + repDeltaForSat(sat), 0, 100);
        // Loved the room: she keeps the room outfit on for the whole
        // walk out (reception + left-wall door) instead of changing
        // back into her arrival uniform.
        c.wearsRoomOutfit = sat >= LOVED_ROOM_SAT;
        c.state = "toExit";
        c.roomId = null;
        if (c.wearsRoomOutfit) {
          popups.push({ x: c.x, y: c.y, text: "好鍾意♡", color: "#ffb3c0", age: 0 });
        }
        log =
          sat >= LOVED_ROOM_SAT
            ? `${c.name} 好鍾意${ROOM_DEFS[c.pref].name}，著住房間嘅衫心滿意足咁走，仲話會再嚟。`
            : sat >= 78
              ? `${c.name} 心滿意足咁走，仲話會再嚟。`
              : sat < 40
                ? `${c.name} 唔係好滿意咁走咗……`
                : `${c.name} 離開工房。`;
      }
    } else if (c.state === "toWait") {
      const room = findRoom(game, customers, c.pref);
      if (room) {
        c.roomId = room.id;
        c.state = "toRoom";
        log = `${c.name} 等到位，前往${ROOM_DEFS[c.pref].name}。`;
      } else if (moveToward(c, c.waitSpot[0], c.waitSpot[1], walkSpeed, dt)) {
        c.state = "waiting";
      }
    } else if (c.state === "waiting") {
      c.moving = false;
      const room = findRoom(game, customers, c.pref);
      if (room) {
        c.roomId = room.id;
        c.state = "toRoom";
        log = `${c.name} 等到位，前往${ROOM_DEFS[c.pref].name}。`;
      } else {
        c.patience -= dt;
        if (c.patience <= 0) {
          c.state = "toExit";
          c.happy = false;
          game.dayStats.lost += 1;
          game.totalLost += 1;
          game.reputation = clamp(game.reputation - 2, 0, 100);
          game.attention = clamp(game.attention + 3, 0, 100);
          log = `${c.name} 等唔到${ROOM_DEFS[c.pref].name}，嬲嬲哋走咗。`;
          popups.push({ x: c.x, y: c.y, text: "冇位…", color: "#8ab8d8", age: 0 });
        }
      }
    } else if (c.state === "toExit") {
      // Back through the reception room, then out the left-wall door.
      if (moveToward(c, RECEPTION_DOOR[0], RECEPTION_DOOR[1], walkSpeed, dt)) {
        c.state = "leaving";
      }
    } else if (c.state === "leaving") {
      if (moveToward(c, ENTRANCE[0], ENTRANCE[1], walkSpeed, dt)) gone.add(c.id);
    }
  }
  customers = customers.filter((c) => !gone.has(c.id));

  // neighbour complaint fine
  if (game.attention >= 85 && game.fineCooldownDay !== game.day) {
    const fine = 800;
    game.money -= fine;
    game.dayStats.fines += fine;
    game.attention = 55;
    game.fineCooldownDay = game.day;
    game.inspection = {
      day: game.day,
      title: "鄰里投訴！",
      line: `哼，nico，鄰里注意太高，俾人投訴到管理處，罰咗 ${moneyFmt(fine)}。低調啲，請個接待員幫手遮掩吓，知唔知？`,
      amount: -fine,
      repDelta: 0,
    };
    log = `鄰里投訴，罰款 ${moneyFmt(fine)}。`;
  }

  // day end -> ledger (normal settlement, incl. event net money)
  if (game.progress >= 1 && game.phase === "open") {
    settleDay(game, customers);
    customers = [];
    log = `第 ${game.day} 天完結，埋單喇。`;
  }

  return { game, customers, spawnIn, log, tick: prev.tick + 1, popups, cleanerPos, cleanerFacing };
}

type MenuTab = "rooms" | "staff" | "ledger" | "goals" | "saves";
type Sheet =
  | { kind: "room"; roomId: string }
  | { kind: "menu"; tab: MenuTab }
  | null;

type SaveSlot = "slot1" | "slot2" | "slot3";
const SAVE_SLOTS: { slot: SaveSlot; label: string }[] = [
  { slot: "slot1", label: "存檔 1" },
  { slot: "slot2", label: "存檔 2" },
  { slot: "slot3", label: "存檔 3" },
];

export function App() {
  const [sim, setSim] = useState<Sim>(() => freshSim());
  const [loaded, setLoaded] = useState(false);
  const [buildType, setBuildType] = useState<RoomType | null>(null);
  // Move mode: time freezes (the loop below checks moveMode alongside
  // paused, so the player's own pause/speed settings are untouched and
  // simply resume on exit). moveRoomId = the room currently picked up.
  const [moveMode, setMoveMode] = useState(false);
  const [moveRoomId, setMoveRoomId] = useState<string | null>(null);
  // Keyboard cursor tile in move mode (arrow keys + Enter mirror taps).
  const [moveCursor, setMoveCursor] = useState<{ x: number; y: number } | null>(null);
  const [buildCat, setBuildCat] = useState<RoomCategory | "all">("all");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [notice, setNotice] = useState("");
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [confirmNew, setConfirmNew] = useState(false);
  // Free-text random-event response + its judgement result screen.
  // Time stays paused while either is open (pendingEventId pauses
  // the sim; the loop below also freezes on eventResult).
  const [customEventText, setCustomEventText] = useState("");
  const [customEventError, setCustomEventError] = useState("");
  const [eventResult, setEventResult] = useState<{
    event: RandomEventDef;
    judgement: EventJudgement;
    typed: string;
    appliedLog: string;
  } | null>(null);
  const [cheatOpen, setCheatOpen] = useState(false);
  const [confirmCheatSkip, setConfirmCheatSkip] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<{
    kind: "save" | "load" | "delete";
    slot: SaveSlot;
  } | null>(null);
  const [demolishArm, setDemolishArm] = useState(false);
  const [splitArm, setSplitArm] = useState(false);
  const [lastAutoSave, setLastAutoSave] = useState("");
  const [logs, setLogs] = useState<string[]>([]);
  useEffect(() => {
    if (sim.log) {
      setLogs((prev) => (prev[0] === sim.log ? prev : [sim.log, ...prev].slice(0, 7)));
    }
  }, [sim.log]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Map camera (pinch zoom / pan / double-tap). mapViewRef mirrors the
  // state synchronously so successive gesture moves compose correctly
  // before React re-renders.
  const [mapView, setMapViewState] = useState<MapView>(MAP_VIEW_HOME);
  // Map label density （簡潔/詳細/隱藏）: compact by default so labels
  // never cover the shop; remembered on this device only.
  const [labelMode, setLabelMode] = useState<LabelMode>(() => {
    try {
      const saved = window.localStorage.getItem("queen-label-mode");
      return saved === "detail" || saved === "hidden" ? saved : "compact";
    } catch {
      return "compact";
    }
  });
  const cycleLabelMode = () => {
    setLabelMode((prev) => {
      const next: LabelMode =
        prev === "compact" ? "detail" : prev === "detail" ? "hidden" : "compact";
      try {
        window.localStorage.setItem("queen-label-mode", next);
      } catch {
        // private mode: the toggle still works for this session
      }
      return next;
    });
  };
  const mapViewRef = useRef<MapView>(MAP_VIEW_HOME);
  const setMapView = (view: MapView) => {
    const clamped = clampMapView(view);
    mapViewRef.current = clamped;
    setMapViewState(clamped);
  };
  // Pointer-gesture bookkeeping for pinch/pan/tap on the map canvas.
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    mode: "idle" | "maybeTap" | "pan" | "pinch";
    startX: number;
    startY: number;
    startView: MapView;
    downAt: number;
    pinchDist: number;
    pinchWorld: [number, number];
  }>({
    mode: "idle",
    startX: 0,
    startY: 0,
    startView: MAP_VIEW_HOME,
    downAt: 0,
    pinchDist: 1,
    pinchWorld: [0, 0],
  });
  const lastTapRef = useRef<{ at: number; x: number; y: number } | null>(null);
  const pendingTapTimer = useRef<number | undefined>(undefined);
  const gameRef = useRef(sim.game);
  gameRef.current = sim.game;
  const noticeTimer = useRef<number | undefined>(undefined);

  const game = sim.game;

  const showNotice = (text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3400);
  };

  // ---- load saves once ----
  const savesQuery = useQuery({ queryKey: ["saves"], queryFn: () => api.getSaves({}) });
  useEffect(() => {
    if (loaded) return;
    if (savesQuery.data) {
      const auto = savesQuery.data.auto ? parseGame(savesQuery.data.auto.stateJson) : null;
      if (auto) {
        setSim(freshSim(auto));
        const relocated =
          savesQuery.data.auto && saveHasReceptionConflict(savesQuery.data.auto.stateJson);
        const deletedRefund = savesQuery.data.auto
          ? saveDeletedRoomRefund(savesQuery.data.auto.stateJson)
          : null;
        const mergeSummary = savesQuery.data.auto
          ? saveMergeSummary(savesQuery.data.auto.stateJson)
          : null;
        setSim((s) => ({
          ...s,
          log: deletedRefund
            ? `已刪除嘅房種（${deletedRefund.names.join("、")}）拆走咗，退返 ${moneyFmt(deletedRefund.refund)} 入存款，其他進度保留。`
            : mergeSummary
              ? `相鄰同類房自動${mergeSummary.labels.join("；")}，容量同收入都有加成，乜都冇唔見。`
              : relocated
                ? "接待房起好喇，原本嗰格嘅房搬咗去最近空位，冇刪到。"
                : `讀返存檔，繼續第 ${auto.day} 天嘅經營。`,
        }));
      }
      setLoaded(true);
    } else if (savesQuery.isError) {
      setLoaded(true);
      showNotice("讀唔到存檔，暫時由新店開始。");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savesQuery.data, savesQuery.isError, loaded]);

  // ---- autosave every few seconds + when tab hidden ----
  const autoSave = useMutation({
    mutationFn: (stateJson: string) => api.saveGame({ slot: "auto", stateJson }),
    onSuccess: () =>
      setLastAutoSave(
        new Date().toLocaleTimeString("zh-HK", { hour: "2-digit", minute: "2-digit" }),
      ),
    onError: () => {},
  });
  const autoSaveRef = useRef(autoSave.mutate);
  autoSaveRef.current = autoSave.mutate;
  useEffect(() => {
    if (!loaded) return;
    const save = () => autoSaveRef.current(JSON.stringify(gameRef.current));
    const id = window.setInterval(save, 3500);
    const onVis = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loaded]);

  // ---- game loop ----
  useEffect(() => {
    if (!loaded) return;
    const id = window.setInterval(() => {
      // Move mode freezes time and customers completely; only the
      // animation tick advances so highlights keep pulsing.
      if (paused || moveMode || eventResult) setSim((s) => ({ ...s, tick: s.tick + 1 }));
      else setSim((s) => tickSim(s, 0.1 * speed));
    }, 100);
    return () => window.clearInterval(id);
  }, [loaded, paused, speed, moveMode, eventResult]);

  // ---- canvas render ----
  const selectedRoomId =
    moveRoomId ?? (sheet?.kind === "room" ? sheet.roomId : null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    drawBoard(ctx, {
      game: sim.game,
      customers: sim.customers.map((c) =>
        c.state === "inRoom"
          ? {
              ...c,
              activity: activityFor(
                c.pref,
                c.id,
                sim.tick,
                isGroupActivityRoom(
                  sim.game.rooms.find((r) => r.id === c.roomId),
                  sim.customers,
                ),
              ),
            }
          : c,
      ),
      camera: mapView,
      labelMode,
      uiScale: canvas.clientWidth > 0 ? canvas.clientWidth / CANVAS_W : 1,
      buildType,
      selectedRoomId,
      moveMode,
      moveRoomId,
      moveCursor,
      tick: sim.tick,
      popups: sim.popups,
      cleanerPos: sim.game.staff.cleaner ? sim.cleanerPos : null,
      cleanerFacing: sim.cleanerFacing,
      receptionistPos: sim.game.staff.receptionist ? [0.36, 4.3] : null,
      // Stationed behind the reception desk, facing arriving guests:
      // the entrance and check-in spots project screen-LEFT of her.
      receptionistFacing: -1,
    });
  }, [sim, buildType, selectedRoomId, moveMode, moveRoomId, moveCursor, loaded, mapView, labelMode]);

  const goals = useMemo(
    () => [
      { label: "起多一間房（共 2 間）", done: game.totalBuilt >= 2 },
      {
        label: "合併一間大房（同類房相鄰）",
        done: game.rooms.some((r) => isMergedRoom(r)),
      },
      { label: "升級一間房到 Lv2", done: game.rooms.some((r) => r.level >= 2) },
      { label: "接待第一位客人", done: game.totalServed >= 1 },
      { label: "累計接待 20 位客人", done: game.totalServed >= 20 },
      { label: "聲望升到 60", done: game.reputation >= 60 },
      { label: "請一位員工幫手", done: game.staff.cleaner || game.staff.receptionist },
      { label: "擴地一次", done: game.landLevel >= 1 },
      {
        label: "集齊 5 種唔同房間",
        done: new Set(game.rooms.map((r) => r.type)).size >= 5,
      },
    ],
    [game],
  );
  const nextGoal = goals.find((g) => !g.done);

  // ---- actions ----
  const tapBuildCard = (type: RoomType) => {
    if (moveMode) {
      showNotice("移動模式中，撳「完成移動」先可以起房。");
      return;
    }
    const def = ROOM_DEFS[type];
    if (buildType === type) {
      setBuildType(null);
      return;
    }
    if (game.money < def.cost) {
      showNotice(`唔夠錢起${def.name}，要 ${moneyFmt(def.cost)}，你得 ${moneyFmt(game.money)}。`);
      return;
    }
    setBuildType(type);
    setSheet(null);
    showNotice(`揀一格綠色地磚起${def.name}。`);
  };

  const enterMoveMode = () => {
    if (game.phase === "ledger" || game.inspection || game.pendingEventId) {
      showNotice("而家唔可以移動房間，處理好眼前嘅事先啦。");
      return;
    }
    if (game.rooms.length === 0) {
      showNotice("未有房間可以移動，先起一間房啦。");
      return;
    }
    setBuildType(null);
    setSheet(null);
    setMoveRoomId(null);
    const first = game.rooms[0];
    setMoveCursor(first ? { x: first.x, y: first.y } : null);
    setMoveMode(true);
    showNotice("移動模式：時間暫停，撳一間房拎起佢。");
  };

  const exitMoveMode = () => {
    setMoveMode(false);
    setMoveRoomId(null);
    setMoveCursor(null);
    showNotice(
      paused
        ? "完成移動，時間仍然暫停（你之前撳咗暫停）。"
        : "完成移動，時間繼續，客人返嚟喇。",
    );
  };


  // One move-mode tile activation, shared by canvas taps and the
  // keyboard cursor: pick a room up (a merged room moves as one
  // whole footprint), cancel on its original footprint, reject
  // anchors where the footprint does not fit, otherwise place it
  // (free, autosaved). Placing beside same-type rooms merges.
  const handleMoveTile = (tx: number, ty: number, tappedRoom?: Room) => {
    setMoveCursor({ x: tx, y: ty });
    if (!moveRoomId) {
      const room =
        tappedRoom ?? game.rooms.find((r) => roomContainsTile(r, tx, ty));
      if (room) {
        setMoveRoomId(room.id);
        setMoveCursor({ x: room.x, y: room.y });
        const size = roomSizeLabel(room);
        showNotice(
          `拎起咗${ROOM_DEFS[room.type].name}${size ? `（${size}，成間一齊搬）` : ""}，撳綠格放低，撳返原位取消。`,
        );
      } else {
        showNotice("撳一間房拎起佢先。");
      }
      return;
    }
    const picked = game.rooms.find((r) => r.id === moveRoomId);
    if (!picked) {
      setMoveRoomId(null);
      return;
    }
    const def = ROOM_DEFS[picked.type];
    // Tapping anywhere on the picked room's own footprint cancels.
    if (tappedRoom?.id === picked.id || roomContainsTile(picked, tx, ty)) {
      setMoveRoomId(null);
      showNotice(`取消移動，${def.name}放返原位。`);
      return;
    }
    // The tapped tile is the footprint's new top-left anchor; the
    // whole footprint must fit on unlocked, empty, non-reception
    // tiles (green anchors on the map show exactly where).
    const destTiles = roomTiles({ x: tx, y: ty, w: roomW(picked), h: roomH(picked) });
    if (destTiles.some((t) => isReceptionTile(t.x, t.y))) {
      showNotice("嗰度係接待房，固定設施嚟，唔可以搬房過去。");
      return;
    }
    if (
      destTiles.some(
        (t) =>
          t.x < 0 || t.y < 0 || t.x >= 7 || t.y >= 6 ||
          !isUnlocked(t.x, t.y, game.landLevel),
      )
    ) {
      showNotice(
        isMergedRoom(picked)
          ? "成間大房放唔落嗰度（有格未擴地或者出界）。揀綠色格啦。"
          : "嗰度未擴地，放唔到。揀綠色格啦。",
      );
      return;
    }
    if (
      game.rooms.some(
        (r) =>
          r.id !== picked.id &&
          destTiles.some((t) => roomContainsTile(r, t.x, t.y)),
      )
    ) {
      showNotice("嗰度已經有房喇，揀過第二格。");
      return;
    }
    // The room keeps type/level/equipment/cleanliness/price and its
    // counters; only x/y change. Guests inside shift with the room;
    // guests still walking there keep their position and head to the
    // new footprint once time resumes. Landing beside same-type
    // rooms auto-merges (split locks in the cluster clear).
    const dx = tx - picked.x;
    const dy = ty - picked.y;
    const placed = game.rooms.map((r) =>
      r.id === picked.id ? { ...r, x: tx, y: ty, noAutoMerge: undefined } : r,
    );
    const forceIds = sameTypeClusterIds(placed, picked.id);
    const { rooms: mergedRooms, merges, idMap } = normalizeMergedRooms(
      placed,
      forceIds,
    );
    const nextGame: GameState = { ...game, rooms: mergedRooms };
    const mergeNote =
      merges.length > 0
        ? `同隔籬${def.name}合併成 ${merges[merges.length - 1]?.w}×${merges[merges.length - 1]?.h} 大房喇！`
        : "";
    setSim((prev) => ({
      ...prev,
      game: nextGame,
      customers: prev.customers.map((c) => {
        const roomId = c.roomId ? (idMap.get(c.roomId) ?? c.roomId) : c.roomId;
        return c.roomId === picked.id && c.state === "inRoom"
          ? {
              ...c,
              roomId,
              x: c.x + dx,
              y: c.y + dy,
              roomTarget: c.roomTarget
                ? ([c.roomTarget[0] + dx, c.roomTarget[1] + dy] as [number, number])
                : null,
            }
          : { ...c, roomId };
      }),
      log: `${def.name} 搬到新位置。${mergeNote}`,
      popups: [
        ...prev.popups,
        {
          x: tx + roomW(picked) / 2,
          y: ty + roomH(picked) / 2,
          text: merges.length > 0 ? "合併！" : "搬好喇",
          color: "#35d07f",
          age: 0,
        },
      ],
    }));
    setMoveRoomId(null);
    // Persist the new layout right away (manual slots untouched).
    autoSaveRef.current(JSON.stringify(nextGame));
    showNotice(
      `${def.name} 搬好喇！${mergeNote}可以再搬第二間，或者撳「完成移動」。`,
    );
  };

  // Keyboard control in move mode: arrows move the cursor tile,
  // Enter/Space picks up or places, Escape cancels/exits.
  useEffect(() => {
    if (!moveMode) return;
    const onKey = (event: KeyboardEvent) => {
      const cursor = moveCursor ?? { x: 2, y: 1 };
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setMoveCursor({ x: Math.min(6, cursor.x + 1), y: cursor.y });
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setMoveCursor({ x: Math.max(0, cursor.x - 1), y: cursor.y });
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setMoveCursor({ x: cursor.x, y: Math.min(5, cursor.y + 1) });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setMoveCursor({ x: cursor.x, y: Math.max(0, cursor.y - 1) });
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleMoveTile(cursor.x, cursor.y);
      } else if (event.key === "Escape") {
        if (moveRoomId) {
          setMoveRoomId(null);
          showNotice("取消移動，房間放返原位。");
        } else {
          exitMoveMode();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // handleMoveTile/exitMoveMode read current state via closure
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveMode, moveCursor, moveRoomId, game, paused]);

  // One tap on the map at client coordinates, inverse-transformed
  // through the camera so room/build/move taps land on the tile the
  // player actually sees at any zoom/pan.
  const handleTapAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const view = mapViewRef.current;
    const sx =
      (((clientX - rect.left) / rect.width) * CANVAS_W - view.tx) / view.scale;
    const sy =
      (((clientY - rect.top) / rect.height) * CANVAS_H - view.ty) / view.scale;
    const [gx, gy] = unproject(sx, sy);
    const tx = Math.floor(gx);
    const ty = Math.floor(gy);

    if (moveMode) {
      const tappedRoom =
        game.rooms.find((r) => roomContainsTile(r, tx, ty)) ??
        game.rooms.find(
          (r) =>
            Math.abs(r.x + roomW(r) / 2 - gx) < roomW(r) / 2 + 0.25 &&
            Math.abs(r.y + roomH(r) / 2 - gy) < roomH(r) / 2 + 0.25,
        );
      handleMoveTile(tx, ty, tappedRoom);
      return;
    }

    if (buildType) {
      const def = ROOM_DEFS[buildType];
      if (isReceptionTile(tx, ty)) {
        showNotice("嗰度係接待房，固定設施嚟，唔可以起房。");
        return;
      }
      if (tx < 0 || ty < 0 || tx >= 7 || ty >= 6 || !isUnlocked(tx, ty, game.landLevel)) {
        showNotice("嗰度未擴地，起唔到房。撳綠色格啦。");
        return;
      }
      if (game.rooms.some((r) => roomContainsTile(r, tx, ty))) {
        showNotice("嗰格已經有房喇，揀過第二格。");
        return;
      }
      if (game.money < def.cost) {
        showNotice(`唔夠錢，要 ${moneyFmt(def.cost)}。`);
        setBuildType(null);
        return;
      }
      const room: Room = {
        id: newId("room"),
        type: buildType,
        x: tx,
        y: ty,
        w: 1,
        h: 1,
        clean: 95,
        price: def.basePrice,
        equipment: [],
        level: 1,
        todayIncome: 0,
        totalServed: 0,
      };
      // Building beside same-type rooms auto-merges them into one
      // bigger room (2 in line = 大房， 2x2 = 豪華大房， bigger
      // rectangles/squares likewise); guests remap to the survivor.
      const placed = [...game.rooms, room];
      const forceIds = sameTypeClusterIds(placed, room.id);
      const { rooms: mergedRooms, merges, idMap } = normalizeMergedRooms(
        placed,
        forceIds,
      );
      const lastMerge = merges[merges.length - 1];
      const mergeNote = lastMerge
        ? `同隔籬${def.name}合併成 ${lastMerge.w}×${lastMerge.h} 大房喇，容量同滿意都有加成！`
        : "";
      const nextGame: GameState = {
        ...game,
        money: game.money - def.cost,
        rooms: mergedRooms,
        totalBuilt: game.totalBuilt + 1,
      };
      setSim((s) => ({
        ...s,
        game: nextGame,
        customers: s.customers.map((c) => ({
          ...c,
          roomId: c.roomId ? (idMap.get(c.roomId) ?? c.roomId) : c.roomId,
        })),
        log: `${def.name} 起好喇。${mergeNote}`,
        popups: [
          ...s.popups,
          {
            x: tx + 0.5,
            y: ty + 0.5,
            text: merges.length > 0 ? "合併！" : def.short,
            color: "#35d07f",
            age: 0,
          },
        ],
      }));
      autoSaveRef.current(JSON.stringify(nextGame));
      setBuildType(null);
      showNotice(`${def.name} 起好喇！${mergeNote}`);
      return;
    }

    const room =
      game.rooms.find((r) => roomContainsTile(r, tx, ty)) ??
      game.rooms.find(
        (r) =>
          Math.abs(r.x + roomW(r) / 2 - gx) < roomW(r) / 2 + 0.25 &&
          Math.abs(r.y + roomH(r) / 2 - gy) < roomH(r) / 2 + 0.25,
      );
    if (room) {
      setDemolishArm(false);
      setSplitArm(false);
      setSheet({ kind: "room", roomId: room.id });
    } else if (isReceptionTile(tx, ty)) {
      setSheet(null);
      showNotice(
        game.staff.receptionist
          ? "接待房：新客人喺度登記等位，接待員駐守接待枱。"
          : "接待房：新客人喺度登記等位，請個接待員會快啲。",
      );
    } else {
      setSheet(null);
    }
  };

  // ---- map gestures: two-finger pinch zooms around the pinch
  // midpoint, one-finger drag pans when zoomed, double-tap toggles
  // 2x/reset, a clean single tap selects/builds/moves. Pinch and
  // drag never fall through to a tap, and touch-action:none on the
  // canvas keeps the page itself from scrolling or zooming. ----
  const clientToLogical = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return [CANVAS_W / 2, CANVAS_H / 2];
    return [
      ((clientX - rect.left) / rect.width) * CANVAS_W,
      ((clientY - rect.top) / rect.height) * CANVAS_H,
    ];
  };

  const toggleZoomAt = (clientX: number, clientY: number) => {
    const view = mapViewRef.current;
    if (view.scale > 1.01) {
      setMapView(MAP_VIEW_HOME);
      showNotice("地圖還原全圖。");
    } else {
      const [lx, ly] = clientToLogical(clientX, clientY);
      setMapView(zoomMapViewAt(view, lx, ly, 2));
      showNotice("放大咗，拖動可以周圍睇，連撳兩下還原。");
    }
  };

  const registerTap = (clientX: number, clientY: number) => {
    const now = performance.now();
    const last = lastTapRef.current;
    if (
      last &&
      now - last.at < 330 &&
      Math.hypot(clientX - last.x, clientY - last.y) < 52
    ) {
      // Double-tap: cancel the pending single tap so it never
      // selects/builds/moves, and toggle the zoom instead.
      window.clearTimeout(pendingTapTimer.current);
      lastTapRef.current = null;
      toggleZoomAt(clientX, clientY);
      return;
    }
    lastTapRef.current = { at: now, x: clientX, y: clientY };
    window.clearTimeout(pendingTapTimer.current);
    pendingTapTimer.current = window.setTimeout(() => {
      lastTapRef.current = null;
      handleTapAt(clientX, clientY);
    }, 330);
  };

  const onMapPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    canvasRef.current?.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (!a || !b) return;
      const view = mapViewRef.current;
      const [mx, my] = clientToLogical((a.x + b.x) / 2, (a.y + b.y) / 2);
      gesture.mode = "pinch";
      gesture.startView = view;
      gesture.pinchDist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      gesture.pinchWorld = [(mx - view.tx) / view.scale, (my - view.ty) / view.scale];
      window.clearTimeout(pendingTapTimer.current);
      lastTapRef.current = null;
    } else if (pointersRef.current.size === 1) {
      gesture.mode = "maybeTap";
      gesture.startX = event.clientX;
      gesture.startY = event.clientY;
      gesture.startView = mapViewRef.current;
      gesture.downAt = performance.now();
    }
  };

  const onMapPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    event.preventDefault();
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    if (gesture.mode === "pinch" && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (!a || !b) return;
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const scale = clamp(
        gesture.startView.scale * (dist / gesture.pinchDist),
        1,
        3,
      );
      const [mx, my] = clientToLogical((a.x + b.x) / 2, (a.y + b.y) / 2);
      setMapView({
        scale,
        tx: mx - gesture.pinchWorld[0] * scale,
        ty: my - gesture.pinchWorld[1] * scale,
      });
    } else if (gesture.mode === "maybeTap" || gesture.mode === "pan") {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (gesture.mode === "maybeTap" && Math.hypot(dx, dy) > 8) {
        // Dragging: pan only makes sense zoomed in; at 1x the drag
        // is simply not a tap (and never scrolls the page).
        gesture.mode = "pan";
      }
      if (gesture.mode === "pan" && gesture.startView.scale > 1.01) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        setMapView({
          scale: gesture.startView.scale,
          tx: gesture.startView.tx + (dx / rect.width) * CANVAS_W,
          ty: gesture.startView.ty + (dy / rect.height) * CANVAS_H,
        });
      }
    }
  };

  const onMapPointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const wasTracked = pointersRef.current.delete(event.pointerId);
    if (!wasTracked) return;
    event.preventDefault();
    const gesture = gestureRef.current;
    if (gesture.mode === "pinch") {
      const remaining = [...pointersRef.current.values()][0];
      if (remaining) {
        // One finger lifts mid-pinch: keep panning with the other,
        // and its eventual release must not count as a tap.
        gesture.mode = "pan";
        gesture.startX = remaining.x;
        gesture.startY = remaining.y;
        gesture.startView = mapViewRef.current;
      } else {
        gesture.mode = "idle";
      }
      return;
    }
    if (pointersRef.current.size > 0) return;
    if (
      gesture.mode === "maybeTap" &&
      event.type === "pointerup" &&
      performance.now() - gesture.downAt < 700
    ) {
      registerTap(event.clientX, event.clientY);
    }
    gesture.mode = "idle";
  };

  const zoomStep = (factor: number) => {
    setMapView(
      zoomMapViewAt(
        mapViewRef.current,
        CANVAS_W / 2,
        CANVAS_H / 2,
        mapViewRef.current.scale * factor,
      ),
    );
  };

  // Desktop wheel zoom over the map (non-passive so the page does
  // not scroll instead).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const lx = ((event.clientX - rect.left) / rect.width) * CANVAS_W;
      const ly = ((event.clientY - rect.top) / rect.height) * CANVAS_H;
      const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
      setMapView(
        zoomMapViewAt(mapViewRef.current, lx, ly, mapViewRef.current.scale * factor),
      );
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // setMapView only touches refs/state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const updateGame = (fn: (g: GameState) => GameState, log?: string) =>
    setSim((s) => ({ ...s, game: fn(structuredClone(s.game)), log: log ?? s.log }));

  const buyEquipment = (room: Room, equipId: string) => {
    const def = ROOM_DEFS[room.type];
    const equip = def.equipment.find((e) => e.id === equipId);
    if (!equip || room.equipment.includes(equipId)) return;
    if (game.money < equip.cost) {
      showNotice(`唔夠錢買${equip.name}，要 ${moneyFmt(equip.cost)}。`);
      return;
    }
    updateGame(
      (g) => {
        g.money -= equip.cost;
        const r = g.rooms.find((x) => x.id === room.id);
        if (r) {
          r.equipment = [...r.equipment, equipId];
          // Record it on the first merged component missing it, so
          // splitting later keeps the item with a real room.
          const comp = r.components?.find((c) => !c.equipment.includes(equipId));
          if (comp) comp.equipment = [...comp.equipment, equipId];
        }
        return g;
      },
      `${def.name} 加裝咗${equip.name}，客人會更滿意。`,
    );
    showNotice(`加裝咗${equip.name}，已經擺入房間入面。`);
  };

  const cleanRoom = (room: Room) => {
    const cost = roomCleanCost(room);
    if (game.money < cost) {
      showNotice(`唔夠錢清潔，要 ${moneyFmt(cost)}。`);
      return;
    }
    updateGame(
      (g) => {
        g.money -= cost;
        const r = g.rooms.find((x) => x.id === room.id);
        if (r) r.clean = 100;
        return g;
      },
      `${ROOM_DEFS[room.type].name} 清潔完畢，閃令令。`,
    );
  };

  const demolishRoom = (room: Room) => {
    const def = ROOM_DEFS[room.type];
    // Merged rooms refund every component tile's spend.
    const refund = roomDemolishRefund(room);
    setSim((s) => ({
      ...s,
      game: {
        ...s.game,
        money: s.game.money + refund,
        rooms: s.game.rooms.filter((r) => r.id !== room.id),
      },
      customers: s.customers.map((c) =>
        c.roomId === room.id
          ? {
              ...c,
              state: "toExit" as const,
              roomId: null,
              // Same rule as a normal departure: a guest who was
              // loving the room keeps its outfit on the way out.
              wearsRoomOutfit:
                c.wearsRoomOutfit ||
                (c.state === "inRoom" && (c.sat ?? 0) >= LOVED_ROOM_SAT),
            }
          : c,
      ),
      log: `拆咗${def.name}${roomSizeLabel(room) ? `（${roomSizeLabel(room)}）` : ""}，退返 ${moneyFmt(refund)}。`,
    }));
    setSheet(null);
    setDemolishArm(false);
    setSplitArm(false);
    showNotice(`拆卸完成，退返 ${moneyFmt(refund)}。`);
  };

  const upgradeRoom = (room: Room) => {
    const cost = roomUpgradeCost(room);
    if (cost === null) {
      showNotice("呢間房已經係 Lv3 最高級喇。");
      return;
    }
    if (game.money < cost) {
      showNotice(`唔夠錢升級，要 ${moneyFmt(cost)}，你得 ${moneyFmt(game.money)}。`);
      return;
    }
    const def = ROOM_DEFS[room.type];
    const nextLevel = (room.level + 1) as Room["level"];
    setSim((s) => ({
      ...s,
      game: {
        ...s.game,
        money: s.game.money - cost,
        rooms: s.game.rooms.map((r) =>
          r.id === room.id
            ? {
                ...r,
                level: nextLevel,
                // Upgrading a merged room upgrades every tile.
                components: r.components?.map((c) => ({ ...c, level: nextLevel })),
              }
            : r,
        ),
      },
      log: `${def.name} 升級到 Lv${nextLevel}，裝修煥然一新。`,
      popups: [
        ...s.popups,
        { x: room.x + roomW(room) / 2, y: room.y + roomH(room) / 2, text: `Lv${nextLevel}！`, color: "#e8c268", age: 0 },
      ],
    }));
    showNotice(`${def.name} 升級到 Lv${nextLevel}！`);
  };

  /**
   * Split a merged room back into its original 1x1 rooms in place
   * (confirm first in the panel). Guests inside are shared out
   * among the component rooms and shifted onto their tiles; split
   * rooms stay split until a build/move touches the cluster.
   */
  const splitRoom = (room: Room) => {
    if (!isMergedRoom(room)) return;
    const def = ROOM_DEFS[room.type];
    const parts = splitMergedRoom(room);
    const nextGame: GameState = {
      ...game,
      rooms: [...game.rooms.filter((r) => r.id !== room.id), ...parts],
    };
    let guestIndex = 0;
    setSim((prev) => ({
      ...prev,
      game: nextGame,
      customers: prev.customers.map((c) => {
        if (c.roomId !== room.id) return c;
        const part = parts[guestIndex % parts.length] ?? parts[0];
        guestIndex += 1;
        if (!part) return { ...c, roomId: null, state: "toExit" as const };
        return c.state === "inRoom"
          ? {
              ...c,
              roomId: part.id,
              x: part.x + 0.5,
              y: part.y + 0.65,
              roomTarget: null,
            }
          : { ...c, roomId: part.id };
      }),
      log: `${def.name}（${roomSizeLabel(room)}）分拆返做 ${parts.length} 間獨立房，裝備同等級保留。`,
      popups: [
        ...prev.popups,
        {
          x: room.x + roomW(room) / 2,
          y: room.y + roomH(room) / 2,
          text: "分拆！",
          color: "#8ab8d8",
          age: 0,
        },
      ],
    }));
    setSplitArm(false);
    setDemolishArm(false);
    setSheet({ kind: "room", roomId: parts[0]?.id ?? room.id });
    autoSaveRef.current(JSON.stringify(nextGame));
    showNotice(
      `分拆完成：${parts.length} 間${def.name}各自獨立。想再合併，搬一間房入嚟或者起多間喺隔籬啦。`,
    );
  };

  const toggleStaff = (role: "cleaner" | "receptionist") => {
    const hired = !game.staff[role];
    updateGame(
      (g) => {
        g.staff[role] = hired;
        return g;
      },
      hired
        ? role === "cleaner"
          ? "請咗清潔員，會自動打掃最污糟嘅房。"
          : "請咗接待員，入座快啲、鄰里注意升得慢啲。"
        : role === "cleaner"
          ? "解僱咗清潔員。"
          : "解僱咗接待員。",
    );
  };

  const expandLand = () => {
    if (game.landLevel >= 2) {
      showNotice("已經擴到最大喇。");
      return;
    }
    const cost = EXPAND_COSTS[game.landLevel] ?? 0;
    if (game.money < cost) {
      showNotice(`擴地要 ${moneyFmt(cost)}，你得 ${moneyFmt(game.money)}，儲多陣先啦。`);
      return;
    }
    updateGame(
      (g) => {
        g.money -= cost;
        g.landLevel += 1;
        return g;
      },
      "擴地完成，多咗地磚可以起房。",
    );
    showNotice("擴地完成！新地磚可以起房喇。");
  };

  const slotSave = useMutation({
    mutationFn: (slot: SaveSlot) =>
      api.saveGame({ slot, stateJson: JSON.stringify(gameRef.current) }),
    onSuccess: async (_data, slot) => {
      await savesQuery.refetch();
      const label = SAVE_SLOTS.find((x) => x.slot === slot)?.label ?? slot;
      showNotice(`已存入${label}，主人幫你記住而家嘅工房。`);
    },
    onError: () => showNotice("存檔失敗，陣間再試。"),
  });

  const slotDelete = useMutation({
    mutationFn: (slot: SaveSlot) => api.clearSave({ slot }),
    onSuccess: async (_data, slot) => {
      await savesQuery.refetch();
      const label = SAVE_SLOTS.find((x) => x.slot === slot)?.label ?? slot;
      showNotice(`${label}已刪除。`);
    },
    onError: () => showNotice("刪除失敗，陣間再試。"),
  });

  const requestSlotAction = (kind: "save" | "load" | "delete", slot: SaveSlot) => {
    const existing = savesQuery.data?.[slot] ?? null;
    if (kind === "save" && !existing) {
      slotSave.mutate(slot);
      return;
    }
    if (kind !== "save" && !existing) {
      showNotice("呢個存檔位係空置嘅。");
      return;
    }
    setPendingSlot({ kind, slot });
  };

  const confirmSlotAction = () => {
    if (!pendingSlot) return;
    const { kind, slot } = pendingSlot;
    setPendingSlot(null);
    if (kind === "save") {
      slotSave.mutate(slot);
    } else if (kind === "delete") {
      slotDelete.mutate(slot);
    } else {
      const raw = savesQuery.data?.[slot];
      const parsed = raw ? parseGame(raw.stateJson) : null;
      if (!parsed) {
        showNotice("存檔壞咗，讀唔到。");
        return;
      }
      setSim(freshSim(parsed));
      setSheet(null);
      setBuildType(null);
      setMoveMode(false);
      setMoveRoomId(null);
      setMoveCursor(null);
      const deletedRefund = raw ? saveDeletedRoomRefund(raw.stateJson) : null;
      const mergeSummary = raw ? saveMergeSummary(raw.stateJson) : null;
      showNotice(
        deletedRefund
          ? `讀檔完成，已刪除房種（${deletedRefund.names.join("、")}）拆走咗，退返 ${moneyFmt(deletedRefund.refund)}。`
          : mergeSummary
            ? `讀檔完成，相鄰同類房自動${mergeSummary.labels.join("；")}。`
            : raw && saveHasReceptionConflict(raw.stateJson)
              ? "讀檔完成，接待房嗰格嘅房搬咗去最近空位，冇刪到。"
              : `讀檔完成，返到第 ${parsed.day} 天。`,
      );
    }
  };

  const newGame = useMutation({
    mutationFn: async () => {
      // New game replaces only the current/autosave progress;
      // the three manual save slots stay loadable.
      const fresh = initialGame();
      await api.saveGame({ slot: "auto", stateJson: JSON.stringify(fresh) });
      return fresh;
    },
    onSuccess: (fresh) => {
      void savesQuery.refetch();
      setSim(freshSim(fresh));
      setSheet(null);
      setBuildType(null);
      setMoveMode(false);
      setMoveRoomId(null);
      setMoveCursor(null);
      setConfirmNew(false);
      showNotice("新遊戲開始，唔好令主人失望。");
    },
    onError: () => showNotice("開新遊戲失敗，陣間再試。"),
  });

  const nextDay = () => {
    setSim((s) => {
      const g = structuredClone(s.game);
      const log = advanceDay(g);
      return { ...s, game: g, customers: [], spawnIn: 2.2, log, popups: [] };
    });
  };

  // ---- random events ----
  const pendingEvent: RandomEventDef | null =
    EVENT_DEFS.find((e) => e.id === game.pendingEventId) ?? null;

  // Fresh input box for every new event card.
  useEffect(() => {
    if (game.pendingEventId) {
      setCustomEventText("");
      setCustomEventError("");
    }
  }, [game.pendingEventId]);

  /** Apply a resolved event choice (preset or judged custom text),
   *  clear the pending event, schedule any second event, autosave.
   *  Returns the applied log line (equipment/spawn notes appended). */
  const applyResolvedEvent = (
    choice: EventChoice,
    mutate?: (g: GameState) => void,
  ): string => {
    let savedGame: GameState | null = null;
    let appliedLog = choice.result;
    setSim((s) => {
      const g = structuredClone(s.game);
      const applied = applyEventChoice(g, s.customers, s.spawnIn, choice);
      appliedLog = applied.log;
      mutate?.(g);
      g.pendingEventId = null;
      // Schedule today's second event, if the quota allows one.
      g.nextEventAt =
        g.eventsToday < g.eventQuotaToday
          ? Math.min(0.9, Math.max(g.progress + 0.16, 0.58 + Math.random() * 0.28))
          : 2;
      savedGame = g;
      return {
        ...s, game: g,
        customers: applied.customers,
        spawnIn: applied.spawnIn,
        log: applied.log,
      };
    });
    if (savedGame) autoSaveRef.current(JSON.stringify(savedGame));
    return appliedLog;
  };

  const resolveEvent = (choice: EventChoice) => {
    applyResolvedEvent(choice);
    showNotice(choice.result);
  };

  /** Judge the player's own typed response, apply its reward /
   *  punishment at once, and show the verdict screen (time stays
   *  paused until 繼續 is pressed). */
  const submitCustomEvent = () => {
    if (!pendingEvent) return;
    const typed = customEventText.trim();
    if (!typed) {
      setCustomEventError("打低你嘅做法先啦，唔好交白卷。");
      return;
    }
    const normalized = normalizeCustomEventText(typed);
    const repeatCount = (game.customEventHistory ?? []).filter(
      (t) => t === normalized,
    ).length;
    const judgement = judgeCustomEvent(pendingEvent, typed, game.money, repeatCount);
    const shortTyped = typed.length > 40 ? `${typed.slice(0, 40)}…` : typed;
    const choice: EventChoice = {
      label: `自訂做法：${shortTyped}`,
      summary: judgement.summary,
      result: `事件【${pendingEvent.title}】自訂做法「${shortTyped}」判定${judgement.tier}：${judgement.summary}。`,
      effect: judgement.effect,
    };
    const appliedLog = applyResolvedEvent(choice, (g) => {
      g.customEventHistory = [...(g.customEventHistory ?? []), normalized].slice(-12);
    });
    setEventResult({ event: pendingEvent, judgement, typed, appliedLog });
    setCustomEventText("");
    setCustomEventError("");
  };

  // ---- cheat panel ----
  // Every cheat applies immediately, is logged as 作弊, and autosaves
  // right away (not just on the periodic autosave).
  const applyCheat = (
    mutate: (g: GameState, s: Sim) => Partial<Sim>,
    log: string,
  ) => {
    let savedGame: GameState | null = null;
    setSim((s) => {
      const g = structuredClone(s.game);
      const patch = mutate(g, s);
      savedGame = g;
      return { ...s, ...patch, game: g, log };
    });
    if (savedGame) autoSaveRef.current(JSON.stringify(savedGame));
    showNotice(log);
  };

  const cheatSkipDay = () => {
    setConfirmCheatSkip(false);
    setCheatOpen(false);
    applyCheat(
      (g, s) => {
        // Normal settlement first (wages/history/event net), unless
        // the day already settled into the ledger phase.
        if (g.phase === "open") settleDay(g, s.customers);
        g.inspection = null;
        advanceDay(g);
        return { customers: [], spawnIn: 2.2, popups: [] };
      },
      `作弊：跳到第 ${game.day + 1} 天（已正常結算）。`,
    );
  };

  const cleanerTargetId =
    game.staff.cleaner && game.rooms.length > 0
      ? [...game.rooms].sort((a, b) => a.clean - b.clean)[0]?.id
      : undefined;
  const roomStatus = (room: Room): string => {
    if (occupancy(sim.customers, room.id) > 0) return "使用中";
    if (room.id === cleanerTargetId && room.clean < 98) return "清潔中";
    return "空置";
  };
  const selectedRoom =
    sheet?.kind === "room" ? game.rooms.find((r) => r.id === sheet.roomId) : undefined;
  const lastLedger = game.history[game.history.length - 1];
  const expandCost = game.landLevel < 2 ? (EXPAND_COSTS[game.landLevel] ?? 0) : null;
  const attentionColor =
    game.attention < 30 ? "#35d07f" : game.attention < 55 ? "#d4a94e" : game.attention < 75 ? "#e07a3a" : "#e84a5a";

  if (!loaded) {
    return (
      <OneScreen className="bg-[var(--bg)] text-[var(--text)]">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
          <img src={queenArt as string} alt="明日香女王大人" className="ornate-img w-36" />
          <p className="font-queen text-lg">載入工房中…</p>
        </div>
      </OneScreen>
    );
  }

  return (
    <OneScreen maxWidth="42rem" className="bg-[var(--bg)] text-[var(--text)]">
      {/* HUD */}
      <header className="px-3 pt-2">
        <div className="pixel-panel flex flex-nowrap items-center gap-1.5 whitespace-nowrap bg-[#222236] px-2 py-1.5 text-[13px]">
          <img src={crownArt as string} alt="" className="ornate-img h-7 w-7 shrink-0 object-cover" />
          <span className={game.money < 0 ? "font-bold text-[#e84a5a]" : "font-bold text-[#e8c268]"}>
            {moneyFmt(game.money)}
          </span>
          <span className="text-[var(--dim)]">
            第{game.day}天 {timeLabel(game.progress)}
          </span>
          <span aria-label={`聲望 ${Math.round(game.reputation)}`}>
            ★<span className="font-semibold">{Math.round(game.reputation)}</span>
          </span>
          <span className="ml-auto" style={{ color: attentionColor }}>
            鄰里{attentionLabel(game.attention)} {Math.round(game.attention)}
          </span>
          <button
            type="button"
            aria-label={paused ? "繼續" : "暫停"}
            className="pixel-btn bg-[#343452] px-2 py-0.5 text-[13px]"
            disabled={moveMode}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "▶" : "❚❚"}
          </button>
          <button
            type="button"
            aria-label="切換速度"
            className="pixel-btn bg-[#343452] px-2 py-0.5 text-[13px]"
            disabled={moveMode}
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
          >
            {speed}×
          </button>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-sm border border-black/60 bg-[#141422]" aria-hidden>
          <div
            className="h-full bg-[#c1273f]"
            style={{ width: `${Math.round(game.progress * 100)}%` }}
          />
        </div>
        <nav className="mt-1.5 grid grid-cols-8 gap-1.5 text-[12px] font-semibold" aria-label="工房選單">
          {(
            [
              ["員工", () => setSheet({ kind: "menu", tab: "staff" })],
              ["帳本", () => setSheet({ kind: "menu", tab: "ledger" })],
              ["目標", () => setSheet({ kind: "menu", tab: "goals" })],
              ["房間", () => setSheet({ kind: "menu", tab: "rooms" })],
              [
                expandCost === null
                  ? "已擴最大"
                  : `擴地 $${Math.round(expandCost / 100) / 10}k`,
                expandLand,
              ],
              [
                "存檔",
                () => {
                  void savesQuery.refetch();
                  setSheet({ kind: "menu", tab: "saves" });
                },
              ],
              ["新遊戲", () => setConfirmNew(true)],
              ["作弊", () => setCheatOpen(true)],
            ] as [string, () => void][]
          ).map(([label, fn]) => (
            <button
              key={label}
              type="button"
              aria-label={label === "作弊" ? "作弊，開啟作弊面板" : undefined}
              className={`pixel-btn px-0.5 py-1 leading-tight ${
                label === "作弊"
                  ? "bg-[#5c3a12] font-bold text-[#ffd98a]"
                  : "bg-[#2b2b44]"
              }`}
              onClick={fn}
            >
              {label}
            </button>
          ))}
        </nav>
        <p className="mt-1.5 truncate text-[13px] leading-5 text-[#d8d4f0]" aria-live="polite">
          {nextGoal ? `目標：${nextGoal.label}　·　` : "目標全部完成，主人好滿意。　·　"}
          {sim.log}
        </p>
      </header>

      {/* isometric pixel shop floor */}
      <OneScreen.Fill className="relative flex flex-col px-2 pt-1">
        <div className="relative">
        <canvas
          ref={canvasRef}
          width={BACKING_W}
          height={BACKING_H}
          onPointerDown={onMapPointerDown}
          onPointerMove={onMapPointerMove}
          onPointerUp={onMapPointerEnd}
          onPointerCancel={onMapPointerEnd}
          onContextMenu={(event) => event.preventDefault()}
          role="img"
          aria-label={
            moveMode
              ? "移動模式，時間暫停：撳房間拎起，再撳綠色地磚放低；兩隻手指可以放大地圖，拖動平移，連撳兩下還原"
              : "女王工房等角像素店面：撳綠色地磚起房，撳房間開管理面板；兩隻手指可以放大地圖，拖動平移，連撳兩下還原"
          }
          className="pixelated mx-auto block h-auto max-h-full w-[84%] max-w-[640px] cursor-pointer touch-none select-none min-[640px]:w-full"
          style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        />
        {/* zoom controls: pinch alternative / fallback */}
        <div className="absolute right-2 bottom-2 flex flex-col items-end gap-1">
          <button
            type="button"
            aria-label={`地圖標籤模式：而家係${labelMode === "compact" ? "簡潔" : labelMode === "detail" ? "詳細" : "隱藏"}，撳嚟切換`}
            className="pixel-btn h-9 bg-[#141422]/92 px-2 text-[12px] leading-none font-bold whitespace-nowrap text-[#f3e9dc]"
            onClick={cycleLabelMode}
          >
            標籤：{labelMode === "compact" ? "簡潔" : labelMode === "detail" ? "詳細" : "隱藏"}
          </button>
          <button
            type="button"
            aria-label="放大地圖"
            className="pixel-btn h-9 w-10 bg-[#141422]/92 text-[17px] leading-none font-bold"
            onClick={() => zoomStep(1.45)}
          >
            ＋
          </button>
          <button
            type="button"
            aria-label="縮小地圖"
            className="pixel-btn h-9 w-10 bg-[#141422]/92 text-[17px] leading-none font-bold"
            onClick={() => zoomStep(1 / 1.45)}
          >
            －
          </button>
          <button
            type="button"
            aria-label={`還原地圖全圖，而家放大 ${Math.round(mapView.scale * 100)}%`}
            className="pixel-btn h-9 w-10 bg-[#141422]/92 text-[11px] leading-none font-bold text-[#e8c268]"
            onClick={() => setMapView(MAP_VIEW_HOME)}
          >
            {Math.round(mapView.scale * 100)}%
          </button>
        </div>
        {moveMode && (
          <div className="absolute inset-x-0 top-2 flex justify-center px-2">
            <div className="pixel-panel flex items-center gap-2 bg-[#141422]/92 px-3 py-1.5 text-[13px]">
              <span className="pixel-blink text-[#e8c268]">■</span>
              <span className="whitespace-nowrap">
                {moveRoomId
                  ? (() => {
                      const moving = game.rooms.find((r) => r.id === moveRoomId);
                      return `移動緊${ROOM_DEFS[moving?.type ?? "standard"].name}${moving && roomSizeLabel(moving) ? `（${roomSizeLabel(moving)}）` : ""}`;
                    })()
                  : "移動模式 · 時間暫停"}
              </span>
              {moveRoomId && (
                <button
                  type="button"
                  className="pixel-btn shrink-0 bg-[#343452] px-2 py-0.5 whitespace-nowrap"
                  onClick={() => {
                    setMoveRoomId(null);
                    showNotice("取消移動，房間放返原位。");
                  }}
                >
                  取消
                </button>
              )}
              <button
                type="button"
                className="pixel-btn shrink-0 bg-[#1d5c3a] px-2 py-0.5 font-bold whitespace-nowrap"
                onClick={exitMoveMode}
              >
                完成移動
              </button>
            </div>
          </div>
        )}
        {buildType && !moveMode && (
          <div className="absolute inset-x-0 top-2 flex justify-center">
            <div className="pixel-panel flex items-center gap-2 bg-[#141422]/92 px-3 py-1.5 text-[13px]">
              <span className="pixel-blink text-[#35d07f]">■</span>
              揀綠格起{ROOM_DEFS[buildType].name}
              <button
                type="button"
                className="pixel-btn bg-[#8e1224] px-2 py-0.5"
                onClick={() => setBuildType(null)}
              >
                取消
              </button>
            </div>
          </div>
        )}
        {notice && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center pr-14 pl-4">
            <p className="pixel-panel bg-[#141422]/94 px-3 py-2 text-center text-[13px]" role="status">
              {notice}
            </p>
          </div>
        )}
        </div>
        <div className="pixel-panel mx-auto mt-1.5 grid w-full max-w-[640px] grid-cols-4 gap-1 bg-[#222236] px-2 py-1.5 text-center">
          {[
            ["今日收入", moneyFmt(game.dayStats.income)],
            ["接待", `${game.dayStats.served} 位`],
            ["等位中", `${sim.customers.filter((c) => c.state === "waiting" || c.state === "toWait" || c.state === "toReception" || c.state === "checkin").length} 位`],
            [
              "房間",
              game.rooms.some((r) => isMergedRoom(r))
                ? `${game.rooms.length} 間/${game.rooms.reduce((s, r) => s + roomArea(r), 0)}格`
                : `${game.rooms.length} 間`,
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-[12px] text-[#c9c6e8]">{label}</div>
              <div className="text-[15px] font-bold">{value}</div>
            </div>
          ))}
          <div className="col-span-4 flex items-center gap-2 px-1 pt-1 text-[12px] text-[#d8d4f0]">
            <span className="shrink-0">鄰里注意</span>
            <div className="h-2.5 flex-1 border border-black/60 bg-[#141422]">
              <div className="h-full" style={{ width: `${game.attention}%`, background: attentionColor }} />
            </div>
            <span>
              {game.staff.cleaner ? "清潔員工作中" : "未請清潔員"} ·{" "}
              {game.staff.receptionist ? "接待員工作中" : "未請接待員"}
            </span>
          </div>
        </div>
        <div className="pixel-panel mx-auto mt-1.5 min-h-[52px] w-full max-w-[640px] flex-1 overflow-hidden bg-[#1b1b2e] px-3 py-1">
          <h2 className="font-queen inline text-[12px] font-bold text-[#d4a94e]">工房日誌</h2>
          <ul className="mt-0.5 space-y-0.5">
            {logs.slice(0, 2).map((line, i) => (
              <li
                key={`${i}-${line}`}
                className={i === 0 ? "truncate text-[13px] leading-[17px]" : "truncate text-[13px] leading-[17px] text-[#c9c6e8]"}
              >
                {line}
              </li>
            ))}
          </ul>
        </div>
      </OneScreen.Fill>

      {/* build cards: category filter + horizontally scrollable cards */}
      <footer className="px-3 pb-1.5">
        <div className="flex items-center gap-1.5 pb-1">
          <button
            type="button"
            aria-label={moveMode ? "完成移動，繼續遊戲" : "進入移動模式，時間暫停，移動房間位置"}
            aria-pressed={moveMode}
            onClick={() => (moveMode ? exitMoveMode() : enterMoveMode())}
            className="pixel-btn shrink-0 px-3 py-1 text-[13px] font-bold whitespace-nowrap"
            style={{ background: moveMode ? "#8e1224" : "#1d5c3a" }}
          >
            {moveMode ? "完成移動" : "移動"}
          </button>
        <div
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto"
          role="group"
          aria-label="建築卡分類"
        >
          <span className="shrink-0 text-[12px] text-[#c9c6e8]">
            起房 · {ROOM_TYPES.length}種
          </span>
          {ROOM_CATEGORIES.map((cat) => {
            const count =
              cat.id === "all"
                ? ROOM_TYPES.length
                : ROOM_TYPES.filter((t) => ROOM_DEFS[t].category === cat.id).length;
            const active = buildCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-label={`顯示${cat.label}房間，${count}種`}
                aria-pressed={active}
                onClick={() => setBuildCat(cat.id)}
                className="pixel-btn shrink-0 px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap"
                style={{ background: active ? "#8e1224" : "#2b2b44" }}
              >
                {cat.label} {count}
              </button>
            );
          })}
          <span className="ml-auto shrink-0 text-[11px] text-[#c9c6e8]">
            左右碌睇晒 →
          </span>
        </div>
        </div>
        <div
          className={`flex snap-x gap-2 overflow-x-auto pb-1 ${moveMode ? "opacity-55" : ""}`}
          aria-label="建築卡列表"
        >
          {ROOM_TYPES.filter(
            (type) => buildCat === "all" || ROOM_DEFS[type].category === buildCat,
          ).map((type) => {
            const def = ROOM_DEFS[type];
            const afford = game.money >= def.cost;
            const active = buildType === type;
            const builtCount = game.rooms
              .filter((r) => r.type === type)
              .reduce((sum, r) => sum + roomArea(r), 0);
            const attentionText =
              def.attention < 0.005 ? "注意低" : def.attention < 0.015 ? "注意中" : "注意高";
            return (
              <button
                key={type}
                type="button"
                aria-label={`起${def.name}，${moneyFmt(def.cost)}，容量${def.capacity}人，參考價${moneyFmt(def.basePrice)}，鄰里${attentionText}`}
                aria-pressed={active}
                onClick={() => tapBuildCard(type)}
                className="pixel-btn relative flex w-[88px] shrink-0 snap-start flex-col items-center gap-0.5 overflow-hidden px-1 pt-1 pb-2 min-[640px]:w-[104px]"
                style={{
                  background: def.cardBg,
                  outline: active ? "3px solid #35d07f" : undefined,
                  opacity: afford ? 1 : 0.72,
                }}
              >
                <img src={ROOM_ART[type].src} alt={`${def.name}插圖`} className="ornate-img h-[36px] w-full object-cover min-[640px]:h-[56px]" />
                <CharacterCanvas type={type} className="pointer-events-none absolute -top-1 left-0 h-[44px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] min-[640px]:h-[62px]" />
                {builtCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 bg-[#1d5c3a]/95 px-1 py-px text-[10px] font-bold text-[#b8ffd8]">
                    已有{builtCount}格
                  </span>
                )}
                <span className="font-queen text-[12px] leading-tight font-bold whitespace-nowrap">{CARD_NAME[type] ?? def.name}</span>
                <span className={afford ? "text-[12px] text-[#e8c268]" : "text-[12px] font-bold text-[#ff8a96]"}>
                  {moneyFmt(def.cost)}
                </span>
                <span className="text-[10px] leading-tight whitespace-nowrap text-[#f0e6d2]">
                  {type === "vip" ? "容1人" : `容${def.capacity}→${def.capacity + 2}人`} · 收{moneyFmt(def.basePrice)}
                </span>
                <span
                  className="text-[10px] leading-tight whitespace-nowrap"
                  style={{
                    color:
                      def.attention < 0.005
                        ? "#35d07f"
                        : def.attention < 0.015
                          ? "#d4a94e"
                          : "#ff8a96",
                  }}
                >
                  鄰里{attentionText}
                </span>
              </button>
            );
          })}
        </div>
        <p className="truncate pt-0.5 text-center text-[11px] text-[#c9c6e8]">
          {moveMode
            ? "移動模式：撳房拎起，再撳綠格放低 · 時間暫停中，搬房唔收錢"
            : "撳建築卡再撳綠格起房 · 同類房相鄰自動合併變大房 · 撳房間管理"}
          {lastAutoSave ? ` · 已自動存檔 ${lastAutoSave}` : ""}
        </p>
      </footer>

      {/* bottom sheet */}
      {sheet && (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            aria-label="關閉面板"
            className="absolute inset-0 h-full w-full bg-black/55"
            onClick={() => setSheet(null)}
          />
          <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[84dvh] w-full max-w-xl overflow-y-auto">
            <div className="pixel-panel bg-[#222236] p-4 pb-safe">
              {sheet.kind === "room" && selectedRoom ? (
                <RoomPanel
                  room={selectedRoom}
                  money={game.money}
                  occupancyNow={occupancy(sim.customers, selectedRoom.id)}
                  occupants={sim.customers
                    .filter(
                      (c) => c.roomId === selectedRoom.id && c.state === "inRoom",
                    )
                    .map((c) => {
                      const group = isGroupActivityRoom(selectedRoom, sim.customers);
                      return {
                        id: c.id,
                        name: c.name,
                        activity: activityFor(selectedRoom.type, c.id, sim.tick, group),
                        activityIndex: activityIndexFor(
                          selectedRoom.type,
                          c.id,
                          sim.tick,
                          group,
                        ),
                        remaining: c.timer,
                        sat: c.sat,
                      };
                    })}
                  status={roomStatus(selectedRoom)}
                  demolishArm={demolishArm}
                  splitArm={splitArm}
                  onClose={() => setSheet(null)}
                  onUpgrade={() => upgradeRoom(selectedRoom)}
                  onBuy={(id) => buyEquipment(selectedRoom, id)}
                  onClean={() => cleanRoom(selectedRoom)}
                  onPrice={(delta) =>
                    updateGame((g) => {
                      const r = g.rooms.find((x) => x.id === selectedRoom.id);
                      if (r) {
                        r.price = clamp(r.price + delta, 50, 3000);
                        // Price changes while merged apply to every
                        // component, so a later split keeps the price.
                        if (r.components)
                          for (const comp of r.components) comp.price = r.price;
                      }
                      return g;
                    })
                  }
                  onDemolish={() =>
                    demolishArm ? demolishRoom(selectedRoom) : setDemolishArm(true)
                  }
                  onSplit={() =>
                    splitArm ? splitRoom(selectedRoom) : setSplitArm(true)
                  }
                />
              ) : sheet.kind === "menu" ? (
                <MenuPanel
                  tab={sheet.tab}
                  game={game}
                  goals={goals}
                  roomRows={game.rooms.map((room) => ({
                    room,
                    occupancyNow: occupancy(sim.customers, room.id),
                    status: roomStatus(room),
                  }))}
                  saves={savesQuery.data ?? null}
                  onTab={(tab) => {
                    if (tab === "saves") void savesQuery.refetch();
                    setSheet({ kind: "menu", tab });
                  }}
                  onClose={() => setSheet(null)}
                  onToggleStaff={toggleStaff}
                  onOpenRoom={(roomId) => {
                    setDemolishArm(false);
                    setSplitArm(false);
                    setSheet({ kind: "room", roomId });
                  }}
                  onSlotAction={requestSlotAction}
                />
              ) : (
                <p className="text-sm text-[var(--dim)]">呢間房已經唔存在。</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* day-end ledger modal */}
      {game.phase === "ledger" && lastLedger && (
        <Modal>
          <img src={ledgerArt as string} alt="帳本插圖" className="ornate-img mx-auto w-28" />
          <h2 className="font-queen mt-2 text-center text-xl font-bold">第 {lastLedger.day} 天帳本</h2>
          <dl className="mt-3 space-y-1.5 text-[15px]">
            <LedgerRow label="收入" value={moneyFmt(lastLedger.income)} />
            <LedgerRow label="員工工資" value={`-${moneyFmt(lastLedger.wages)}`} />
            <LedgerRow label="罰款" value={`-${moneyFmt(lastLedger.fines)}`} />
            {(lastLedger.eventNet ?? 0) !== 0 && (
              <LedgerRow
                label="事件收支"
                value={`${(lastLedger.eventNet ?? 0) >= 0 ? "+" : "-"}${moneyFmt(Math.abs(lastLedger.eventNet ?? 0))}`}
              />
            )}
            <LedgerRow
              label="淨賺"
              value={`${lastLedger.net >= 0 ? "+" : "-"}${moneyFmt(Math.abs(lastLedger.net))}`}
              strong
            />
            <LedgerRow label="接待客人" value={`${lastLedger.served} 位`} />
            <LedgerRow label="流失客人" value={`${lastLedger.lost} 位`} />
            <LedgerRow
              label="聲望變化"
              value={`${lastLedger.repChange >= 0 ? "+" : ""}${lastLedger.repChange}`}
            />
            <LedgerRow label="而家存款" value={moneyFmt(game.money)} strong />
          </dl>
          {game.money < 0 && (
            <p className="mt-2 text-sm text-[#ff8a96]">
              存款負數喇，nico。聽日唔准亂使錢，先賺返啲返嚟。
            </p>
          )}
          <button
            type="button"
            className="pixel-btn mt-4 w-full bg-[#8e1224] py-2.5 font-bold"
            onClick={nextDay}
          >
            開始第 {game.day + 1} 天
          </button>
        </Modal>
      )}

      {/* queen inspection / event modal */}
      {game.phase === "open" && game.inspection && (
        <Modal>
          <div className="flex flex-col items-center text-center">
            <img src={queenArt as string} alt="明日香女王大人" className="ornate-img w-44" />
            <h2 className="font-queen mt-2 text-xl font-bold">{game.inspection.title}</h2>
            <p className="mt-2 text-[15px] leading-relaxed">{game.inspection.line}</p>
            {(game.inspection.amount !== 0 || game.inspection.repDelta !== 0) && (
              <p className="mt-2 text-sm text-[#e8c268]">
                {game.inspection.amount !== 0 &&
                  `${game.inspection.amount > 0 ? "+" : "-"}${moneyFmt(Math.abs(game.inspection.amount))}　`}
                {game.inspection.repDelta !== 0 &&
                  `聲望 ${game.inspection.repDelta > 0 ? "+" : ""}${game.inspection.repDelta}`}
              </p>
            )}
            <button
              type="button"
              className="pixel-btn mt-4 w-full bg-[#8e1224] py-2.5 font-bold"
              onClick={() => updateGame((g) => ({ ...g, inspection: null }))}
            >
              知道喇，主人
            </button>
          </div>
        </Modal>
      )}

      {/* random event card: pauses time until a choice is made */}
      {game.phase === "open" && pendingEvent && (
        <Modal>
          <div className="flex flex-col items-center text-center">
            <img
              src={
                pendingEvent.artQueen
                  ? (queenArt as string)
                  : pendingEvent.artStaff === "cleaner"
                    ? (cleanerArt as string)
                    : pendingEvent.artStaff === "receptionist"
                      ? (receptionistArt as string)
                      : pendingEvent.artType
                        ? CHARACTER_ART[pendingEvent.artType]
                        : (queenArt as string)
              }
              alt={`${pendingEvent.title}角色插圖`}
              className="ornate-img h-44 w-auto object-contain"
            />
            <p className="mt-2 text-[11px] tracking-[0.3em] text-[#d4a94e]">隨機事件</p>
            <h2 className="font-queen mt-1 text-xl font-bold">{pendingEvent.title}</h2>
            <p className="mt-2 text-[15px] leading-relaxed">{pendingEvent.body}</p>
            <div className="mt-4 grid w-full gap-2">
              {pendingEvent.choices.map((choice) => (
                <button
                  key={choice.label}
                  type="button"
                  aria-label={`${choice.label}（${choice.summary}）`}
                  className="pixel-btn bg-[#343452] px-3 py-2.5 text-left"
                  onClick={() => resolveEvent(choice)}
                >
                  <span className="block font-bold">{choice.label}</span>
                  <span className="block text-[12px] text-[#e8c268]">{choice.summary}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 w-full border-t border-[#4a4a72] pt-3 text-left">
              <label htmlFor="custom-event-input" className="block text-[13px] font-bold text-[#ffd98a]">
                或者自己諗做法
              </label>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--dim)]">
                寫得越具體、越對症，判定越好；可以寫埋賠幾多錢（例如 $500）。粗魯、太孤寒或者亂寫會扣分。
              </p>
              <textarea
                id="custom-event-input"
                aria-label="自己輸入做法"
                value={customEventText}
                maxLength={200}
                rows={3}
                placeholder="自己輸入做法…例如：親自上門道歉，送蛋糕同$500賠償，保證加裝隔音，夜晚十點後降低音量"
                className="mt-2 w-full resize-none rounded-[3px] border border-[#4a4a72] bg-[#17172a] px-3 py-2 text-[16px] leading-relaxed text-[var(--text)] placeholder:text-[#7a76a0]"
                onChange={(e) => {
                  setCustomEventText(e.target.value);
                  if (customEventError) setCustomEventError("");
                }}
              />
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="text-[#e84a5a]">{customEventError}</span>
                <span className="text-[var(--dim)]">{customEventText.length}/200</span>
              </div>
              <button
                type="button"
                aria-label="交俾系統判定自訂做法"
                className="pixel-btn mt-1 w-full bg-[#8e1224] px-3 py-2.5 font-bold text-[#fff5ea]"
                onClick={submitCustomEvent}
              >
                交俾系統判定
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[var(--dim)]">時間暫停中，揀一個做法先繼續。</p>
          </div>
        </Modal>
      )}

      {/* custom-event judgement result: time paused until 繼續 */}
      {eventResult && (
        <Modal>
          <div className="flex flex-col items-center text-center">
            <p className="text-[11px] tracking-[0.3em] text-[#d4a94e]">
              系統判定 · {eventResult.event.title}
            </p>
            <h2
              className="font-queen mt-1 text-3xl font-bold"
              style={{
                color:
                  eventResult.judgement.tier === "大成功" ? "#ffd98a"
                  : eventResult.judgement.tier === "成功" ? "#35d07f"
                  : eventResult.judgement.tier === "平平" ? "#a8a4c0"
                  : eventResult.judgement.tier === "失敗" ? "#e07a3a"
                  : "#e84a5a",
              }}
            >
              {eventResult.judgement.tier}
            </h2>
            <p className="mt-1 text-[12px] text-[var(--dim)]">
              判定分 {eventResult.judgement.score}/100
              {eventResult.judgement.intentLabels.length > 0 &&
                ` · 識別到：${eventResult.judgement.intentLabels.join("、")}`}
            </p>
            <blockquote className="mt-3 w-full rounded-[3px] border border-[#4a4a72] bg-[#17172a] px-3 py-2 text-left text-[13px] leading-relaxed text-[#cfc9e8]">
              「{eventResult.typed.length > 120 ? `${eventResult.typed.slice(0, 120)}…` : eventResult.typed}」
            </blockquote>
            <p className="mt-3 text-left text-[14px] leading-relaxed">
              {eventResult.judgement.narrative}
            </p>
            <p className="font-queen mt-2 text-left text-[13px] leading-relaxed text-[#ffd98a]">
              {eventResult.judgement.queenLine}
            </p>
            <div className="mt-4 grid w-full gap-1.5 text-left">
              {(
                [
                  ["誠意", eventResult.judgement.breakdown.sincerity],
                  ["投入", eventResult.judgement.breakdown.investment],
                  ["創意", eventResult.judgement.breakdown.creativity],
                  ["態度", eventResult.judgement.breakdown.attitude],
                ] as [string, number][]
              ).map(([label, value]) => (
                <div key={label} className="flex items-center gap-2 text-[12px]">
                  <span className="w-8 shrink-0 text-[var(--dim)]">{label}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[#17172a]">
                    <div
                      className="h-full"
                      style={{
                        width: `${value}%`,
                        background: value >= 65 ? "#35d07f" : value >= 40 ? "#d4a94e" : "#e84a5a",
                      }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-semibold">{value}</span>
                </div>
              ))}
            </div>
            <div className="pixel-panel mt-4 w-full bg-[#2b2b44] px-3 py-2.5">
              <p className="text-[11px] tracking-[0.2em] text-[var(--dim)]">
                {eventResult.judgement.tier === "失敗" || eventResult.judgement.tier === "大失敗"
                  ? "懲罰"
                  : "報酬 / 結果"}
              </p>
              <p className="mt-0.5 text-[15px] font-bold text-[#e8c268]">
                {eventResult.judgement.summary}
              </p>
              {eventResult.judgement.costNotes.length > 0 && (
                <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                  支出明細：{eventResult.judgement.costNotes.join("、")}
                </p>
              )}
              {eventResult.appliedLog.includes("免費加裝") && (
                <p className="mt-0.5 text-[11px] text-[#35d07f]">免費裝備已經加裝入房間。</p>
              )}
            </div>
            <button
              type="button"
              aria-label="繼續遊戲"
              className="pixel-btn mt-4 w-full bg-[#8e1224] py-2.5 font-bold text-[#fff5ea]"
              onClick={() => setEventResult(null)}
            >
              繼續
            </button>
            <p className="mt-2 text-[11px] text-[var(--dim)]">時間暫停中，撳繼續先恢復營業。</p>
          </div>
        </Modal>
      )}

      {/* cheat panel */}
      {cheatOpen && !confirmCheatSkip && (
        <Modal>
          <h2 className="font-queen text-center text-xl font-bold text-[#ffd98a]">作弊面板</h2>
          <p className="mt-1 text-center text-[12px] text-[var(--dim)]">
            撳一下即刻生效，會記錄低同自動存檔。
          </p>
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              aria-label="作弊加一萬元"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() =>
                applyCheat((g) => { g.money += 10000; return {}; }, "作弊：存款 +$10,000。")
              }
            >
              +$10,000
            </button>
            <button
              type="button"
              aria-label="作弊聲望拉滿"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() =>
                applyCheat((g) => { g.reputation = 100; return {}; }, "作弊：聲望拉滿到 100。")
              }
            >
              聲望拉滿
            </button>
            <button
              type="button"
              aria-label="作弊鄰里注意清零"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() =>
                applyCheat((g) => { g.attention = 0; return {}; }, "作弊：鄰里注意清零。")
              }
            >
              鄰里注意清零
            </button>
            <button
              type="button"
              aria-label="作弊全部房清潔拉滿"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() =>
                applyCheat(
                  (g) => { for (const r of g.rooms) r.clean = 100; return {}; },
                  "作弊：全部房間清潔拉滿。",
                )
              }
            >
              全部房清潔拉滿
            </button>
            <button
              type="button"
              aria-label="作弊立即招來五位客人"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() => {
                if (game.phase === "ledger") {
                  showNotice("帳本時間招唔到客人，開始新一日先啦。");
                  return;
                }
                applyCheat(
                  (g, s) => ({ customers: spawnGuests(g, s.customers, 5) }),
                  "作弊：立即招來 5 位客人，由入口入嚟。",
                );
              }}
            >
              立即招來5位客人
            </button>
            <button
              type="button"
              aria-label="作弊解鎖全部土地"
              className="pixel-btn bg-[#343452] px-3 py-2.5 text-left font-bold"
              onClick={() =>
                applyCheat((g) => { g.landLevel = 2; return {}; }, "作弊：解鎖全部土地。")
              }
            >
              解鎖全部土地
            </button>
            <button
              type="button"
              aria-label="作弊跳到下一日，正常結算"
              className="pixel-btn bg-[#5c3a12] px-3 py-2.5 text-left font-bold text-[#ffd98a]"
              onClick={() => setConfirmCheatSkip(true)}
            >
              跳到下一日（正常結算）
            </button>
            <button
              type="button"
              aria-label="關閉作弊面板"
              className="pixel-btn bg-[#8e1224] px-3 py-2.5 font-bold"
              onClick={() => setCheatOpen(false)}
            >
              關閉
            </button>
          </div>
        </Modal>
      )}

      {/* confirm cheat skip day (only cheat needing confirmation) */}
      {confirmCheatSkip && (
        <Modal>
          <h2 className="font-queen text-center text-xl font-bold">跳到下一日？</h2>
          <p className="mt-2 text-[15px] leading-relaxed">
            會先正常結算今日（員工工資、帳本、事件收支），然後直接開始第 {game.day + 1} 天。
            而家喺工房嘅客人會離開。真係要跳？
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="pixel-btn bg-[#343452] py-2.5"
              onClick={() => setConfirmCheatSkip(false)}
            >
              唔跳住
            </button>
            <button
              type="button"
              aria-label="確定作弊跳到下一日"
              className="pixel-btn bg-[#8e1224] py-2.5 font-bold"
              onClick={cheatSkipDay}
            >
              確定跳日
            </button>
          </div>
        </Modal>
      )}

      {/* confirm new game */}
      {confirmNew && (
        <Modal>
          <img src={crownArt as string} alt="女王皇冠插圖" className="ornate-img mx-auto w-28" />
          <h2 className="font-queen mt-2 text-center text-xl font-bold">開新遊戲？</h2>
          <p className="mt-2 text-[15px] leading-relaxed">
            而家嘅工房同帳本會清除，由第 1 天重新開始。三個存檔位會保留，之後可以讀返。真係要咁做？
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="pixel-btn bg-[#343452] py-2.5"
              onClick={() => setConfirmNew(false)}
            >
              唔好，保留
            </button>
            <button
              type="button"
              className="pixel-btn bg-[#8e1224] py-2.5 font-bold"
              disabled={newGame.isPending}
              onClick={() => newGame.mutate()}
            >
              確定新遊戲
            </button>
          </div>
        </Modal>
      )}

      {/* confirm save-slot action */}
      {pendingSlot && (
        <Modal>
          <img src={keyArt as string} alt="存檔鑰匙插圖" className="ornate-img mx-auto w-24" />
          <h2 className="font-queen mt-2 text-center text-xl font-bold">
            {pendingSlot.kind === "save"
              ? `覆蓋${SAVE_SLOTS.find((x) => x.slot === pendingSlot.slot)?.label}？`
              : pendingSlot.kind === "load"
                ? `讀取${SAVE_SLOTS.find((x) => x.slot === pendingSlot.slot)?.label}？`
                : `刪除${SAVE_SLOTS.find((x) => x.slot === pendingSlot.slot)?.label}？`}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">
            {(() => {
              const raw = savesQuery.data?.[pendingSlot.slot];
              const parsed = raw ? parseGame(raw.stateJson) : null;
              const summary = parsed
                ? `第 ${parsed.day} 天、存款 ${moneyFmt(parsed.money)}、${parsed.rooms.length} 間房`
                : "空置";
              if (pendingSlot.kind === "save")
                return `呢個位而家係${summary}，覆蓋之後舊進度會冇咗。`;
              if (pendingSlot.kind === "load")
                return `存檔係${summary}。讀檔會覆蓋而家未存入存檔位嘅進度。`;
              return `存檔係${summary}，刪除之後救唔返。`;
            })()}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="pixel-btn bg-[#343452] py-2.5"
              onClick={() => setPendingSlot(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="pixel-btn bg-[#8e1224] py-2.5 font-bold"
              onClick={confirmSlotAction}
            >
              {pendingSlot.kind === "save"
                ? "確定覆蓋"
                : pendingSlot.kind === "load"
                  ? "確定讀檔"
                  : "確定刪除"}
            </button>
          </div>
        </Modal>
      )}
    </OneScreen>
  );
}

function Modal({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4">
      <div className="sheet-up pixel-panel max-h-[86dvh] w-full max-w-sm overflow-y-auto bg-[#222236] p-5">
        {children}
      </div>
    </div>
  );
}

function LedgerRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "font-bold text-[#e8c268]" : ""}`}>
      <dt className="text-[var(--dim)]">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Room-themed character sprite (matches the board customers). */
function CharacterCanvas({ type, className }: { type: RoomType; className?: string }) {
  const art = CHARACTER_ART[type];
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCharacter(ctx, type, canvas.width / 2, canvas.height, canvas.height);
  }, [type]);
  if (art) {
    return (
      <img
        src={art}
        alt={`${ROOM_DEFS[type].name}角色`}
        className={`w-auto object-contain ${className ?? ""}`}
        draggable={false}
      />
    );
  }
  return (
    <canvas
      ref={ref}
      width={224}
      height={304}
      className={`w-auto object-contain ${className ?? ""}`}
      role="img"
      aria-label={`${ROOM_DEFS[type].name}角色`}
    />
  );
}

/** Staff character sprite (same artwork as the board staff). */
function StaffCanvas({ role, name, dimmed }: { role: StaffRole; name: string; dimmed?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStaffCharacter(ctx, role, canvas.width / 2, canvas.height, canvas.height);
  }, [role]);
  return (
    <span
      className="ornate-img flex h-20 w-16 shrink-0 items-end justify-center overflow-hidden"
      style={{
        background: "radial-gradient(circle at 50% 30%, #343452 0%, #1c1c30 78%)",
        filter: dimmed ? "saturate(0.55) brightness(0.72)" : undefined,
      }}
    >
      <canvas
        ref={ref}
        width={224}
        height={304}
        className="h-full w-auto object-contain"
        role="img"
        aria-label={`${name}插圖`}
      />
    </span>
  );
}

function Stars({ value, label }: { value: number; label: string }) {
  return (
    <span aria-label={`${label} ${value} 星`} className="tracking-[2px]">
      <span className="text-[#e8c268]">{"★".repeat(value)}</span>
      <span className="text-[#5a4450]">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/** A guest currently inside a room, for the panel scene + list. */
interface OccupantInfo {
  id: string;
  name: string;
  activity: string;
  /** Index into ROOM_ACTIVITIES / POSE_ART for the current activity. */
  activityIndex: number;
  /** Seconds of stay remaining (real seconds at 1x speed). */
  remaining: number;
  sat: number | null;
}

/** Occupant illustration that crossfades when the activity (and so
 *  the pose/prop art) changes, instead of hard-cutting. */
function OccupantFigure({
  art,
  alt,
  className,
  style,
}: {
  art: string;
  alt: string;
  className: string;
  style?: React.CSSProperties;
}) {
  const [prevArt, setPrevArt] = useState<string | null>(null);
  const shownRef = useRef(art);
  useEffect(() => {
    if (shownRef.current !== art) {
      setPrevArt(shownRef.current);
      shownRef.current = art;
      const t = setTimeout(() => setPrevArt(null), 420);
      return () => clearTimeout(t);
    }
  }, [art]);
  return (
    <>
      {prevArt && prevArt !== art && (
        <img
          src={prevArt}
          alt=""
          aria-hidden
          draggable={false}
          className={`${className} pose-fade-out`}
          style={style}
        />
      )}
      <img
        key={art}
        src={art}
        alt={alt}
        draggable={false}
        className={`${className} pose-fade`}
        style={style}
      />
    </>
  );
}

function RoomPreview({ room, occupants }: { room: Room; occupants: OccupantInfo[] }) {
  const def = ROOM_DEFS[room.type];
  // Preload this room's five activity poses so rotation crossfades
  // never wait on a first load.
  useEffect(() => {
    for (const src of POSE_ART[room.type] ?? []) {
      const img = new Image();
      img.src = src;
    }
  }, [room.type]);
  const filter =
    room.level === 1
      ? "saturate(0.82) brightness(0.9)"
      : room.level === 3
        ? "saturate(1.18) brightness(1.06)"
        : "saturate(1.02)";
  const tier = roomSizeTier(room);
  const sizeLabel = roomSizeLabel(room);
  return (
    <div className="relative">
      {/* Each size tier shows its own distinct interior design:
          wide two-zone / lux salon / grand palace hall. */}
      <img
        src={roomArtSrc(room.type, tier)}
        alt={`${def.name}${sizeLabel ? ` ${sizeLabel}` : ""} Lv${room.level} 房間內部插圖`}
        className="block aspect-[4/3] w-full object-cover"
        style={{ filter }}
      />
      {room.level >= 2 && (
        <>
          <span aria-hidden className="absolute top-[16%] left-[7%] h-10 w-10 rounded-full bg-[#e8c268]/40 blur-[7px]" />
          <span aria-hidden className="absolute top-[16%] right-[7%] h-10 w-10 rounded-full bg-[#e8c268]/40 blur-[7px]" />
          <span aria-hidden className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[13px] tracking-[10px] text-[#ffe9a8] drop-shadow-[0_0_6px_#e8c268]">●●●●●</span>
          <span aria-hidden className="absolute inset-x-6 top-5 border-t-2 border-dashed border-[#e8c268]/60" />
        </>
      )}
      {room.level >= 3 && (
        <>
          <span aria-hidden className="pointer-events-none absolute inset-1.5 border border-[#e8c268]/80" />
          <span aria-hidden className="pointer-events-none absolute inset-2.5 border border-[#e8c268]/40" />
          <span aria-hidden className="absolute top-3 left-3 text-[#e8c268] drop-shadow-[0_0_5px_#e8c268]">✦</span>
          <span aria-hidden className="absolute top-3 right-3 text-[#e8c268] drop-shadow-[0_0_5px_#e8c268]">✦</span>
          <span aria-hidden className="absolute inset-y-0 left-0 w-7 bg-[repeating-linear-gradient(90deg,#6e0e20_0_5px,#a31630_5px_8px,#4a0814_8px_12px)] opacity-90" />
          <span aria-hidden className="absolute inset-y-0 right-0 w-7 bg-[repeating-linear-gradient(90deg,#4a0814_0_4px,#a31630_4px_7px,#6e0e20_7px_12px)] opacity-90" />
          <span aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 text-center leading-none">
            <span className="mx-auto block h-5 w-px bg-[#e8c268]" />
            <span className="block text-[20px] text-[#ffe9a8] drop-shadow-[0_0_9px_#e8c268]">✦ ✦ ✦</span>
            <span className="mx-auto mt-0.5 block h-1 w-24 bg-[#e8c268]" />
          </span>
          <img
            src={(room.type === "vip" ? queenArt : crownArt) as string}
            alt={room.type === "vip" ? "明日香女王大人企喺寶座旁" : "Lv3 女王皇冠裝飾"}
            className="ornate-img absolute top-9 right-9 w-14 opacity-95"
          />
        </>
      )}
      {/* Installed equipment stands in the room: every bought item is
          drawn as its own labelled prop on the floor (left / centre /
          right by its catalogue slot, so it always appears in the
          same spot), above the base illustration and below any guest.
          Unbought items never appear; buying one pops it in at once. */}
      {def.equipment.map((equip, index) => {
        if (!room.equipment.includes(equip.id)) return null;
        const art = EQUIP_ART[equip.id];
        if (!art?.src) return null;
        const slotStyle: React.CSSProperties[] = [
          { left: "2.5%", bottom: "5%", width: "18%" },
          { left: "41%", bottom: "3.5%", width: "18%" },
          { right: "2.5%", bottom: "5%", width: "18%" },
        ];
        return (
          <figure
            key={equip.id}
            className="equip-pop pointer-events-none absolute"
            style={slotStyle[index] ?? slotStyle[0]}
          >
            <span
              aria-hidden
              className="absolute -bottom-1 left-1/2 h-2.5 w-[86%] -translate-x-1/2 rounded-full bg-black/60 blur-[3px]"
            />
            <span className="relative block aspect-[4/5] overflow-hidden border border-[#e8c268]/70 shadow-[0_5px_10px_rgba(0,0,0,0.65)]">
              <img
                src={art.src}
                alt={`${equip.name}（已安裝喺房入面）`}
                draggable={false}
                className="absolute inset-0 h-full w-full scale-[1.18] object-cover"
              />
            </span>
            <figcaption className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-[#141422]/92 px-1 py-px text-[10px] leading-tight font-bold whitespace-nowrap text-[#ffe9a8] shadow-[0_2px_5px_rgba(0,0,0,0.6)]">
              {equip.name} ✓
            </figcaption>
          </figure>
        );
      })}
      {/* Guests actually inside: the illustration matches what she is
          doing right now — a dedicated pose per activity where pose
          art exists, otherwise the base character beside a distinct
          activity prop illustration. She drifts between spots with a
          name/activity chip, so an occupied room never looks empty. */}
      {occupants.map((occupant, index) => {
        // Merged rooms show more guests together, spread wider
        // across the grander interior (group activities included).
        const spots =
          occupants.length > 4
            ? [
                { left: "16%", bottom: "4%", height: "46%" },
                { left: "32%", bottom: "7%", height: "50%" },
                { left: "48%", bottom: "4%", height: "52%" },
                { left: "64%", bottom: "7%", height: "50%" },
                { left: "80%", bottom: "4%", height: "46%" },
                { left: "40%", bottom: "12%", height: "44%" },
                { left: "58%", bottom: "12%", height: "44%" },
                { left: "24%", bottom: "12%", height: "42%" },
              ]
            : [
                { left: "30%", bottom: "4%", height: "58%" },
                { left: "51%", bottom: "7%", height: "63%" },
                { left: "70%", bottom: "4%", height: "58%" },
                { left: "41%", bottom: "10%", height: "54%" },
              ];
        const spot = spots[index % spots.length] ?? spots[0];
        const poseArt = POSE_ART[room.type]?.[occupant.activityIndex];
        const art = poseArt ?? CHARACTER_ART[room.type];
        // Group activities (index >= 5, merged rooms) pair the
        // character with a rotating themed equipment prop.
        const propId = poseArt
          ? undefined
          : occupant.activityIndex >= 5
            ? def.equipment[occupant.activityIndex % def.equipment.length]?.id
            : ACTIVITY_PROP_ART[room.type]?.[occupant.activityIndex];
        const propArt = propId ? EQUIP_ART[propId]?.src : undefined;
        if (!spot || !art) return null;
        const delay = `${-index * 1.8}s`;
        // Base-art rooms also shift stance per activity (tilt/flip)
        // so the scene visibly changes with the prop illustration.
        const stance = [
          { rotate: "0deg", scale: "1 1" },
          { rotate: "-3deg", scale: "-1 1" },
          { rotate: "2deg", scale: "0.97 0.97" },
          { rotate: "3deg", scale: "-1.02 1.02" },
          { rotate: "-2deg", scale: "1.03 1.03" },
        ][occupant.activityIndex % 5];
        return (
          <div
            key={occupant.id}
            className="pointer-events-none absolute -translate-x-1/2"
            style={{ left: spot.left, bottom: spot.bottom, height: spot.height, width: "34%" }}
          >
            <div className="occupant-drift relative h-full w-full" style={{ animationDelay: delay }}>
              <span
                aria-hidden
                className="absolute bottom-0 left-1/2 h-3 w-16 -translate-x-1/2 rounded-full bg-black/55 blur-[3px]"
              />
              {propArt && (
                <OccupantFigure
                  art={propArt}
                  alt=""
                  className="ornate-img absolute bottom-0 left-[68%] h-[42%] w-auto max-w-none object-contain opacity-95 drop-shadow-[0_4px_5px_rgba(0,0,0,0.75)]"
                />
              )}
              <OccupantFigure
                art={art}
                alt={`${occupant.name}喺${def.name}入面${occupant.activity}`}
                className="absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 object-contain drop-shadow-[0_4px_5px_rgba(0,0,0,0.75)]"
                style={
                  poseArt || !stance
                    ? undefined
                    : ({
                        rotate: stance.rotate,
                        scale:
                          CHARACTER_NATIVE_FACING[room.type] < 0
                            ? stance.scale.replace(/^(-?[\d.]+)/, (m) =>
                                String(-parseFloat(m)),
                              )
                            : stance.scale,
                      } as React.CSSProperties)
                }
              />
              <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 bg-[#141422]/92 px-1.5 py-0.5 text-[11px] leading-tight font-bold whitespace-nowrap text-[#f3e9dc] shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
                {occupant.name} · <span className="text-[#e8c268]">{occupant.activity}</span>
              </span>
            </div>
          </div>
        );
      })}
      {room.clean < 60 && (
        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-[#141422]/85 px-2 py-0.5 text-[11px] text-[#c9c6e8]">
          {room.clean < 35 ? "好污糟，要即刻清潔" : "有啲塵，記得清潔"}
        </span>
      )}
      {sizeLabel && (
        <span className="absolute top-2 left-2 bg-[#8e1224]/92 px-2 py-0.5 text-[11px] font-bold text-[#ffe9a8] shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
          {sizeLabel}
        </span>
      )}
    </div>
  );
}

function RoomPanel({
  room,
  money,
  occupancyNow,
  occupants,
  status,
  demolishArm,
  splitArm,
  onClose,
  onUpgrade,
  onBuy,
  onClean,
  onPrice,
  onDemolish,
  onSplit,
}: {
  room: Room;
  money: number;
  occupancyNow: number;
  occupants: OccupantInfo[];
  status: string;
  demolishArm: boolean;
  splitArm: boolean;
  onClose: () => void;
  onUpgrade: () => void;
  onBuy: (equipId: string) => void;
  onClean: () => void;
  onPrice: (delta: number) => void;
  onDemolish: () => void;
  onSplit: () => void;
}) {
  const def = ROOM_DEFS[room.type];
  const capacity = roomCapacity(room);
  const refPrice = roomRefPrice(room);
  const upgradeCost = roomUpgradeCost(room);
  const area = roomArea(room);
  const merged = isMergedRoom(room);
  const sizeLabel = roomSizeLabel(room);
  const nextRoom: Room | null =
    room.level < 3
      ? {
          ...room,
          level: (room.level + 1) as Room["level"],
          components: room.components?.map((c) => ({
            ...c,
            level: (room.level + 1) as Room["level"],
          })),
        }
      : null;
  const refund = roomDemolishRefund(room);
  const cleanCost = roomCleanCost(room);
  const statusColor =
    status === "使用中" ? "#35d07f" : status === "清潔中" ? "#8ab8d8" : "#b8a294";
  return (
    <div>
      <div className="flex items-start gap-2">
        <CharacterCanvas type={room.type} className="h-24 shrink-0 drop-shadow-[0_3px_3px_rgba(0,0,0,0.7)]" />
        <div className="min-w-0 flex-1">
          <h2 className="font-queen text-lg leading-tight font-bold">
            {def.name}
            {sizeLabel && (
              <span className="ml-2 bg-[#5c3a12] px-1.5 py-0.5 align-middle text-[12px] text-[#ffd98a]">
                {sizeLabel}
              </span>
            )}
            <span className="ml-2 bg-[#8e1224] px-1.5 py-0.5 align-middle text-[12px] text-[#f3e9dc]">
              Lv{room.level}
            </span>
          </h2>
          <p className="mt-0.5 text-[13px]">
            <Stars value={roomStars(room)} label={`${def.name}評級`} />
            <span className="ml-2 text-[var(--dim)]">{def.desc}</span>
          </p>
        </div>
        <button type="button" aria-label="關閉房間面板" className="pixel-btn bg-[#343452] px-2.5 py-1" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="pixel-panel mt-2 overflow-hidden bg-[#141422]">
        <RoomPreview room={room} occupants={occupants} />
      </div>

      {merged && (
        <p className="pixel-panel mt-2 bg-[#2b2118] px-3 py-2 text-[13px] leading-relaxed">
          <span className="font-bold text-[#ffd98a]">合併加成</span>
          ：{area} 格合併，容量 +{mergeCapacityBonus(area)} 人（共 {capacity} 人）、
          滿意 +{mergeSatBonus(area)}、參考價已包合併溢價。
          兩位或以上客人同時喺入面會解鎖多人活動（合照／時裝騷／茶會）。
        </p>
      )}

      {occupants.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="房入面嘅客人">
          {occupants.map((occupant) => (
            <li
              key={occupant.id}
              className="pixel-panel flex items-center gap-2 bg-[#1d2b26] px-2.5 py-1.5 text-[13px]"
            >
              <span aria-hidden className="h-2 w-2 shrink-0 bg-[#35d07f]" />
              {(() => {
                const thumb =
                  POSE_ART[room.type]?.[occupant.activityIndex] ??
                  (occupant.activityIndex >= 5
                    ? EQUIP_ART[
                        def.equipment[
                          occupant.activityIndex % def.equipment.length
                        ]?.id ?? ""
                      ]?.src
                    : EQUIP_ART[
                        ACTIVITY_PROP_ART[room.type]?.[occupant.activityIndex] ?? ""
                      ]?.src);
                return thumb ? (
                  <img
                    key={thumb}
                    src={thumb}
                    alt=""
                    aria-hidden
                    draggable={false}
                    className="pose-fade h-11 w-auto shrink-0 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.7)]"
                  />
                ) : null;
              })()}
              <span className="font-bold">{occupant.name}</span>
              <span className="text-[#e8c268]">{occupant.activity}</span>
              <span className="ml-auto shrink-0 text-[12px] text-[var(--dim)]">
                {occupant.sat !== null ? `滿意 ${Math.round(occupant.sat)} · ` : ""}
                仲有約 {Math.max(1, Math.ceil(occupant.remaining))} 秒
              </span>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
        {(
          [
            ["狀態", status, statusColor],
            ["使用中", `${occupancyNow}/${capacity} 人`, undefined],
            ["清潔度", `${Math.round(room.clean)}%`, undefined],
            ["裝備", `${room.equipment.length}/3`, undefined],
            ["今日收入", moneyFmt(room.todayIncome), "#e8c268"],
            ["累計接待", `${room.totalServed} 位`, undefined],
          ] as [string, string, string | undefined][]
        ).map(([label, value, color]) => (
          <div key={label} className="pixel-panel bg-[#2b2b44] px-1 py-1.5">
            <dt className="text-[12px] text-[#c9c6e8]">{label}</dt>
            <dd className="text-[14px] font-bold" style={color ? { color } : undefined}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-2.5 h-3 border border-black/60 bg-[#141422]" aria-hidden>
        <div
          className="h-full"
          style={{
            width: `${room.clean}%`,
            background: room.clean < 35 ? "#c1273f" : room.clean < 60 ? "#d4a94e" : "#35d07f",
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[14px]">入場費</span>
        <button type="button" aria-label="減價二十蚊" className="pixel-btn bg-[#343452] px-3 py-1" onClick={() => onPrice(-20)}>
          −$20
        </button>
        <span className="min-w-16 text-center font-bold text-[#e8c268]">{moneyFmt(room.price)}</span>
        <button type="button" aria-label="加價二十蚊" className="pixel-btn bg-[#343452] px-3 py-1" onClick={() => onPrice(20)}>
          +$20
        </button>
        <span className="text-[12px] text-[var(--dim)]">
          Lv{room.level} 參考價 {moneyFmt(refPrice)}
        </span>
      </div>

      {/* upgrade */}
      <div className="pixel-panel mt-3 bg-[#2b2b44] p-3">
        {nextRoom && upgradeCost !== null ? (
          <>
            <div className="flex items-center gap-2">
              <h3 className="font-queen shrink-0 font-bold whitespace-nowrap">升級到 Lv{nextRoom.level}</h3>
              <span className="hidden text-[12px] text-[var(--dim)] min-[440px]:block">裝修、容量同口碑一齊升</span>
              <button
                type="button"
                aria-label={`升級${def.name}到 Lv${nextRoom.level}，${moneyFmt(upgradeCost)}`}
                className="pixel-btn ml-auto shrink-0 bg-[#8e1224] px-3 py-1.5 font-bold whitespace-nowrap"
                disabled={money < upgradeCost}
                onClick={onUpgrade}
              >
                升級 {moneyFmt(upgradeCost)}
              </button>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[13px] text-[var(--dim)]">
              <li>
                容量 {capacity} → {roomCapacity(nextRoom)} 人
                {room.type === "vip" && !merged ? "（女王專屬，維持 1 人）" : ""}
                {merged ? `（成間 ${sizeLabel} 一齊升級）` : ""}
              </li>
              <li>
                滿意加成 +{roomSatBonus(room)} → +{roomSatBonus(nextRoom)}
                {room.type === "vip" ? "（VIP 特別加成）" : ""}
                {merged ? "（已包合併加成）" : ""}
              </li>
              <li>
                參考價 {moneyFmt(refPrice)} → {moneyFmt(roomRefPrice(nextRoom))}，房間圖升級，
                客人更鍾意揀呢間
              </li>
            </ul>
            {money < upgradeCost && (
              <p className="mt-1.5 text-[12px] text-[#ff8a96]">
                唔夠錢升級，要 {moneyFmt(upgradeCost)}，你得 {moneyFmt(money)}。
              </p>
            )}
          </>
        ) : (
          <p className="text-[14px]">
            <span className="font-queen font-bold text-[#e8c268]">Lv3 最高級</span>
            <span className="ml-2 text-[var(--dim)]">
              容量 {capacity} 人 · 滿意加成 +{roomSatBonus(room)} · 參考價 {moneyFmt(refPrice)}
            </span>
          </p>
        )}
      </div>

      <h3 className="font-queen mt-4 font-bold">
        裝備 <span className="text-[13px] text-[var(--dim)]">{room.equipment.length}/3</span>
      </h3>
      <ul className="mt-2 grid grid-cols-3 gap-2">
        {def.equipment.map((equip, index) => {
          const owned = room.equipment.includes(equip.id);
          const art = EQUIP_ART[equip.id];
          return (
            <li key={equip.id} className="pixel-panel relative flex flex-col bg-[#23233a] p-1.5">
              {art && (
                <img
                  src={art.src}
                  alt={`${equip.name}插圖`}
                  className="ornate-img aspect-square w-full object-cover"
                  style={owned ? undefined : { filter: "saturate(0.75) brightness(0.82)" }}
                />
              )}
              {owned && (
                <span className="absolute top-2.5 right-2.5 bg-[#1d5c3a]/95 px-1.5 py-0.5 text-[10px] font-bold text-[#b8ffd8]">
                  已安裝 ✓
                </span>
              )}
              <span className="font-queen text-center text-[13px] leading-tight font-bold">{equip.name}</span>
              <span className="text-center text-[11px]">
                <Stars value={equipStars(index)} label={equip.name} />
              </span>
              <span className="mt-0.5 flex-1 text-center text-[11px] leading-snug text-[#d8d4f0]">
                {equip.desc} · 滿意 +{equip.sat}
              </span>
              {owned ? (
                <span className="mt-1.5 py-1.5 text-center text-[12px] font-bold text-[#35d07f]">使用中</span>
              ) : (
                <button
                  type="button"
                  aria-label={`買${equip.name}，${moneyFmt(equip.cost)}`}
                  className="pixel-btn mt-1.5 w-full bg-[#8e1224] py-1.5 text-[13px] font-bold"
                  disabled={money < equip.cost}
                  onClick={() => onBuy(equip.id)}
                >
                  {moneyFmt(equip.cost)}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="pixel-btn bg-[#2e5a44] py-2.5"
          disabled={room.clean > 95}
          onClick={onClean}
        >
          {room.clean > 95 ? "已經好乾淨" : `即刻清潔 ${moneyFmt(cleanCost)}`}
        </button>
        <button
          type="button"
          className="pixel-btn py-2.5"
          style={{ background: demolishArm ? "#c1273f" : "#343452" }}
          onClick={onDemolish}
        >
          {demolishArm
            ? `確定拆${merged ? "成間大房" : ""}？退 ${moneyFmt(refund)}`
            : `拆卸${merged ? "成間" : ""}（退 ${moneyFmt(refund)}）`}
        </button>
      </div>
      {merged && (
        <button
          type="button"
          aria-label={`分拆${def.name}${sizeLabel}返做 ${area} 間獨立房`}
          className="pixel-btn mt-2 w-full py-2.5 font-bold"
          style={{ background: splitArm ? "#c1273f" : "#2e4a5a" }}
          onClick={onSplit}
        >
          {splitArm
            ? `確定分拆？變返 ${area} 間獨立${def.name}，裝備同等級保留`
            : `分拆返做 ${area} 間獨立房`}
        </button>
      )}
      {money < cleanCost && room.clean <= 95 && (
        <p className="mt-2 text-[12px] text-[#ff8a96]">存款唔夠清潔費喇。</p>
      )}
    </div>
  );
}

type SaveSummary = { stateJson: string; updatedAt: string } | null;

function MenuPanel({
  tab,
  game,
  goals,
  roomRows,
  saves,
  onTab,
  onClose,
  onToggleStaff,
  onOpenRoom,
  onSlotAction,
}: {
  tab: MenuTab;
  game: GameState;
  goals: { label: string; done: boolean }[];
  roomRows: { room: Room; occupancyNow: number; status: string }[];
  saves: Record<SaveSlot, SaveSummary> | null;
  onTab: (tab: MenuTab) => void;
  onClose: () => void;
  onToggleStaff: (role: "cleaner" | "receptionist") => void;
  onOpenRoom: (roomId: string) => void;
  onSlotAction: (kind: "save" | "load" | "delete", slot: SaveSlot) => void;
}) {
  const wages =
    (game.staff.cleaner ? WAGES.cleaner : 0) + (game.staff.receptionist ? WAGES.receptionist : 0);
  return (
    <div>
      <div className="flex items-center gap-2">
        {(
          [
            ["rooms", "房間"],
            ["staff", "員工"],
            ["ledger", "帳本"],
            ["goals", "目標"],
            ["saves", "存檔"],
          ] as [MenuTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            className="pixel-btn px-2.5 py-1.5 text-[13px] font-semibold"
            style={{ background: tab === key ? "#8e1224" : "#343452" }}
            onClick={() => onTab(key)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-label="關閉面板"
          className="pixel-btn ml-auto bg-[#343452] px-2.5 py-1"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      {tab === "rooms" && (
        <div className="mt-3 space-y-2">
          {roomRows.length === 0 && (
            <p className="text-[14px] text-[var(--dim)]">未有房間，撳下面建築卡起一間啦。</p>
          )}
          {roomRows.map(({ room, occupancyNow, status }) => {
            const def = ROOM_DEFS[room.type];
            return (
              <button
                key={room.id}
                type="button"
                aria-label={`開${def.name}${roomSizeLabel(room) ? ` ${roomSizeLabel(room)}` : ""} Lv${room.level} 面板`}
                className="pixel-panel flex w-full items-center gap-3 bg-[#2b2b44] p-2.5 text-left"
                onClick={() => onOpenRoom(room.id)}
              >
                <img src={roomArtSrc(room.type, roomSizeTier(room))} alt={`${def.name}${roomSizeLabel(room) ? ` ${roomSizeLabel(room)}` : ""}插圖`} className="ornate-img h-14 w-14 shrink-0 object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="font-queen block font-bold">
                    {def.name}
                    {roomSizeLabel(room) && (
                      <span className="ml-1.5 bg-[#5c3a12] px-1 py-0.5 align-middle text-[11px] text-[#ffd98a]">
                        {roomSizeLabel(room)}
                      </span>
                    )}
                    <span className="ml-1.5 bg-[#8e1224] px-1 py-0.5 align-middle text-[11px] text-[#f3e9dc]">
                      Lv{room.level}
                    </span>{" "}
                    <Stars value={roomStars(room)} label={`${def.name}評級`} />
                  </span>
                  <span className="block text-[12px] text-[var(--dim)]">
                    {status} · {occupancyNow}/{roomCapacity(room)} 人 · 清潔 {Math.round(room.clean)}% ·
                    裝備 {room.equipment.length}/3 · 今日 {moneyFmt(room.todayIncome)}
                  </span>
                </span>
                <span className="shrink-0 text-[var(--dim)]" aria-hidden>›</span>
              </button>
            );
          })}
          <p className="text-[12px] text-[var(--dim)]">撳房間睇大圖、升級同添購裝備。</p>
        </div>
      )}

      {tab === "saves" && (
        <div className="mt-3 space-y-2.5">
          <p className="text-[13px] text-[var(--dim)]">
            三個手動存檔位，自動存檔會另外保留，唔會俾存檔位覆蓋。
          </p>
          {SAVE_SLOTS.map(({ slot, label }) => {
            const raw = saves?.[slot] ?? null;
            const parsed = raw ? parseGame(raw.stateJson) : null;
            return (
              <div key={slot} className="pixel-panel bg-[#2b2b44] p-3">
                <div className="flex items-center gap-2.5">
                  <img src={keyArt as string} alt="" className="ornate-img h-12 w-12 shrink-0 object-cover" style={parsed ? undefined : { filter: "grayscale(0.8) brightness(0.6)" }} />
                  <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-queen font-bold">{label}</h3>
                  {parsed && raw ? (
                    <span className="text-[12px] text-[var(--dim)]">
                      {new Date(raw.updatedAt).toLocaleString("zh-HK", {
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  ) : (
                    <span className="text-[13px] text-[var(--dim)]">空置</span>
                  )}
                </div>
                {parsed ? (
                  <p className="mt-1 text-[13px]">
                    第 {parsed.day} 天 · 存款 {moneyFmt(parsed.money)} · {parsed.rooms.length} 間房
                    {parsed.rooms.some((r) => r.level > 1)
                      ? ` · 最高 Lv${Math.max(...parsed.rooms.map((r) => r.level))}`
                      : ""}
                  </p>
                ) : (
                  <p className="mt-1 text-[13px] text-[var(--dim)]">未存過嘢，可以存入而家嘅進度。</p>
                )}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    aria-label={`存入${label}`}
                    className="pixel-btn bg-[#2e5a44] py-1.5 text-[13px] font-semibold"
                    onClick={() => onSlotAction("save", slot)}
                  >
                    存檔
                  </button>
                  <button
                    type="button"
                    aria-label={`讀取${label}`}
                    className="pixel-btn bg-[#8e1224] py-1.5 text-[13px] font-semibold"
                    disabled={!parsed}
                    onClick={() => onSlotAction("load", slot)}
                  >
                    讀檔
                  </button>
                  <button
                    type="button"
                    aria-label={`刪除${label}`}
                    className="pixel-btn bg-[#343452] py-1.5 text-[13px]"
                    disabled={!parsed}
                    onClick={() => onSlotAction("delete", slot)}
                  >
                    刪除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "staff" && (
        <div className="mt-3 space-y-2.5">
          {(
            [
              {
                role: "cleaner" as const,
                name: "清潔員",
                desc: "自動打掃最污糟嘅房，保持清潔度，客人更滿意。",
                wage: WAGES.cleaner,
              },
              {
                role: "receptionist" as const,
                name: "接待員",
                desc: "客人入座快啲、等位耐啲，鄰里注意升得慢啲。",
                wage: WAGES.receptionist,
              },
            ]
          ).map((s) => {
            const hired = game.staff[s.role];
            return (
              <div key={s.role} className="pixel-panel bg-[#2b2b44] p-3">
                <div className="flex items-center gap-2">
                  <StaffCanvas role={s.role} name={s.name} dimmed={!hired} />
                  <h3 className="font-queen font-bold">{s.name}</h3>
                  <span className={hired ? "text-[13px] text-[#35d07f]" : "text-[13px] text-[var(--dim)]"}>
                    {hired ? "工作中" : "未聘請"}
                  </span>
                  <button
                    type="button"
                    aria-label={hired ? `解僱${s.name}` : `聘請${s.name}`}
                    className="pixel-btn ml-auto px-3 py-1.5"
                    style={{ background: hired ? "#343452" : "#2e5a44" }}
                    onClick={() => onToggleStaff(s.role)}
                  >
                    {hired ? "解僱" : "聘請"}
                  </button>
                </div>
                <p className="mt-1 text-[13px] text-[var(--dim)]">
                  {s.desc} 日薪 {moneyFmt(s.wage)}，日結時扣。
                </p>
              </div>
            );
          })}
          <p className="text-[13px] text-[var(--dim)]">今日預計工資支出：{moneyFmt(wages)}</p>
        </div>
      )}

      {tab === "ledger" && (
        <div className="mt-3">
          <img src={ledgerArt as string} alt="帳本插圖" className="ornate-img mx-auto mb-2 w-24" />
          <p className="text-[14px]">
            今日至今：收入 {moneyFmt(game.dayStats.income)} · 接待 {game.dayStats.served} 位 ·
            流失 {game.dayStats.lost} 位 · 罰款 {moneyFmt(game.dayStats.fines)} · 事件收支{" "}
            {(game.dayStats.eventNet ?? 0) >= 0 ? "+" : "-"}
            {moneyFmt(Math.abs(game.dayStats.eventNet ?? 0))}
          </p>
          {game.history.length === 0 ? (
            <p className="mt-2 text-[13px] text-[var(--dim)]">未有過去帳目，過咗今日就會有第一筆。</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {[...game.history].reverse().map((h) => (
                <li key={h.day} className="pixel-panel bg-[#2b2b44] px-3 py-2 text-[13px]">
                  <span className="font-bold">第 {h.day} 天</span> · 收入 {moneyFmt(h.income)} ·
                  工資 -{moneyFmt(h.wages)} · 罰款 -{moneyFmt(h.fines)} ·{" "}
                  <span className={h.net >= 0 ? "text-[#35d07f]" : "text-[#ff8a96]"}>
                    淨 {h.net >= 0 ? "+" : "-"}
                    {moneyFmt(Math.abs(h.net))}
                  </span>
                  <span className="block text-[var(--dim)]">
                    接待 {h.served} 位 · 流失 {h.lost} 位 · 聲望 {h.repChange >= 0 ? "+" : ""}
                    {h.repChange}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "goals" && (
        <>
          <div className="mt-3 flex items-end justify-center gap-3">
            <img src={crownArt as string} alt="女王皇冠插圖" className="ornate-img w-24" />
            <span className="flex items-end" aria-label="唔同房間嘅客人角色">
              <CharacterCanvas type="stocking" className="h-20" />
              <CharacterCanvas type="maid" className="-ml-3 h-20" />
              <CharacterCanvas type="leather" className="-ml-3 h-20" />
            </span>
            <img src={deedArt as string} alt="擴地地契插圖" className="ornate-img w-24" />
          </div>
        <ul className="mt-3 space-y-2">
          {goals.map((g) => (
            <li key={g.label} className="flex items-center gap-2 text-[15px]">
              <span
                className="flex h-6 w-6 items-center justify-center border-2 border-black/60 text-[13px]"
                style={{ background: g.done ? "#2e5a44" : "#141422", color: "#35d07f" }}
                aria-hidden
              >
                {g.done ? "✓" : ""}
              </span>
              <span className={g.done ? "text-[var(--dim)] line-through" : ""}>{g.label}</span>
            </li>
          ))}
          <li className="pt-1 text-[13px] text-[var(--dim)]">
            累計接待 {game.totalServed} 位 · 流失 {game.totalLost} 位 · 起咗 {game.totalBuilt} 間房
          </li>
        </ul>
        </>
      )}
    </div>
  );
}
