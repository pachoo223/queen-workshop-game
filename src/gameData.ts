// 女王工房 — game definitions and persistent state shape.
//
// 13 room types, matching the player's redrawn character sheet
// (2026-12-17): 普通客房、黑絲高跟鞋、束腰蕾絲、皮革、乳膠/Zentai、
// 女僕、兔女郎、機器人、OL、巫女、馬術、真空床、女王VIP. The five
// types not on that sheet (kigu 人偶、balloon 氣球、fursuit 獸裝、
// ballet 芭蕾、mirror 鏡房) were permanently deleted at the player's
// instruction; a built room of a deleted type in an old save is
// removed on load with its build + upgrade + equipment spend
// refunded (see LEGACY_DELETED_ROOMS / parseGame), everything else
// in the save preserved. Room type strings are stored in saves, so
// the remaining types keep their ids.

export type RoomType =
  | "standard"
  | "stocking"
  | "corset"
  | "leather"
  | "latex"
  | "maid"
  | "bunny"
  | "robot"
  | "office"
  | "miko"
  | "equestrian"
  | "vacuum"
  | "vip";

export type RoomCategory = "daily" | "costume" | "theme" | "queen";

export const ROOM_CATEGORIES: { id: RoomCategory | "all"; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "daily", label: "日常" },
  { id: "costume", label: "服裝" },
  { id: "theme", label: "主題" },
  { id: "queen", label: "女王" },
];

export interface EquipDef {
  id: string;
  name: string;
  en: string;
  cost: number;
  sat: number; // satisfaction bonus
  desc: string;
}

export interface RoomDef {
  type: RoomType;
  name: string;
  short: string;
  en: string;
  category: RoomCategory;
  cost: number;
  capacity: number;
  basePrice: number;
  /** 鄰里注意 gained per second per room of this type (before decay). */
  attention: number;
  /** Base customer-demand weight before built-room / reputation scaling. */
  demand: number;
  /** 0 everyday, 1 themed, 2 premium — demand grows with reputation. */
  tier: 0 | 1 | 2;
  /** Flat satisfaction adjustment for staying in this room type. */
  satBase: number;
  floor: string;
  floorAlt: string;
  wall: string;
  wallDark: string;
  trim: string;
  cardBg: string;
  desc: string;
  equipment: EquipDef[];
}

const eq = (
  id: string,
  name: string,
  en: string,
  cost: number,
  sat: number,
  desc: string,
): EquipDef => ({ id, name, en, cost, sat, desc });

export const ROOM_DEFS: Record<RoomType, RoomDef> = {
  standard: {
    type: "standard", name: "普通客房", short: "普通", en: "STANDARD",
    category: "daily", cost: 900, capacity: 3, basePrice: 140,
    attention: -0.002, demand: 1.3, tier: 0, satBase: -3,
    floor: "#4a3a2e", floorAlt: "#403227", wall: "#5c4a38", wallDark: "#46382a",
    trim: "#d8b25a", cardBg: "#262640",
    desc: "平平無奇嘅客房，最唔惹鄰里注意，容納最多人。",
    equipment: [
      eq("std-bed", "標準雙人床", "STANDARD BED", 200, 8, "乾淨企理，瞓得舒服"),
      eq("std-desk", "茶几書桌", "TEA DESK", 350, 11, "飲杯茶，睇吓夜景"),
      eq("std-bath", "浴缸套間", "BATH SUITE", 600, 14, "浸個熱水浴先走"),
    ],
  },
  stocking: {
    type: "stocking", name: "黑絲高跟鞋房", short: "黑絲", en: "STOCKING HEEL",
    category: "costume", cost: 1500, capacity: 2, basePrice: 220,
    attention: 0.008, demand: 1.1, tier: 0, satBase: 0,
    floor: "#4a2436", floorAlt: "#402030", wall: "#5c2e44", wallDark: "#472336",
    trim: "#d4a94e", cardBg: "#262640",
    desc: "黑絲襪同高跟鞋展示、試鞋專區。",
    equipment: [
      eq("stocking-rack", "絲襪展示架", "STOCKING RACK", 300, 8, "唔同厚度嘅黑絲一字排開"),
      eq("heel-wall", "高跟鞋牆", "HEEL WALL", 600, 11, "成面牆都係閃令令嘅鞋跟"),
      eq("mirror-zone", "鏡面試鞋區", "MIRROR ZONE", 1000, 14, "低角度鏡面，睇到最靚嘅腳背"),
    ],
  },
  corset: {
    type: "corset", name: "束腰蕾絲房", short: "束腰", en: "CORSET LACE",
    category: "costume", cost: 2000, capacity: 2, basePrice: 290,
    attention: 0.012, demand: 1.0, tier: 1, satBase: 2,
    floor: "#4e2438", floorAlt: "#431e30", wall: "#63304a", wallDark: "#4c2438",
    trim: "#f0a8c8", cardBg: "#262640",
    desc: "束腰同蕾絲禮服展示，粉黑配搭最啱打卡。",
    equipment: [
      eq("corset-rack", "束腰展示架", "CORSET STAND", 400, 8, "黑蕾絲束腰企喺金架上面"),
      eq("lace-wardrobe", "蕾絲衣櫃", "LACE WARDROBE", 650, 11, "成櫃粉白蕾絲裙"),
      eq("fitting-mirror", "試身鏡", "FITTING MIRROR", 950, 14, "橢圓金框鏡，照出最靚曲線"),
    ],
  },
  leather: {
    type: "leather", name: "皮革房", short: "皮革", en: "LEATHER",
    category: "costume", cost: 2300, capacity: 2, basePrice: 330,
    attention: 0.014, demand: 0.95, tier: 1, satBase: 2,
    floor: "#3a2a20", floorAlt: "#32241b", wall: "#4a3628", wallDark: "#382a1f",
    trim: "#c98a4e", cardBg: "#262640",
    desc: "皮褸、長靴同皮沙發，成間房都係皮革香。",
    equipment: [
      eq("leather-jacket", "皮褸展示", "LEATHER JACKET", 450, 8, "黑色機車皮褸，型到爆"),
      eq("boot-wall", "長靴牆", "BOOT WALL", 750, 11, "黑啡長靴一字排開"),
      eq("leather-sofa", "皮沙發", "LEATHER SOFA", 1100, 14, "拉扣皮沙發，坐落唔想起身"),
    ],
  },
  latex: {
    type: "latex", name: "乳膠/Zentai房", short: "乳膠", en: "LATEX ZENTAI",
    category: "costume", cost: 2400, capacity: 2, basePrice: 320,
    attention: 0.018, demand: 1.0, tier: 1, satBase: 0,
    floor: "#332a5e", floorAlt: "#2c2452", wall: "#423870", wallDark: "#322a56",
    trim: "#b18cff", cardBg: "#262640",
    desc: "乳膠全身衣同 Zentai 展示、保養。",
    equipment: [
      eq("latex-wardrobe", "乳膠全身衣櫃", "LATEX WARDROBE", 500, 8, "拋光到反光嘅全身衣"),
      eq("zentai-mannequin", "Zentai 展示模特", "ZENTAI DOLL", 800, 11, "全包式模特企喺房中央"),
      eq("polish-bench", "拋光保養台", "POLISH BENCH", 1200, 14, "專人上光，滑到反光"),
    ],
  },
  maid: {
    type: "maid", name: "女僕房", short: "女僕", en: "MAID",
    category: "daily", cost: 1700, capacity: 2, basePrice: 250,
    attention: 0.004, demand: 1.05, tier: 0, satBase: 1,
    floor: "#3c3048", floorAlt: "#342a40", wall: "#4e3e5e", wallDark: "#3c2f4a",
    trim: "#f3e9dc", cardBg: "#262640",
    desc: "女僕裝展示加下午茶，萌到客人唔捨得走。",
    equipment: [
      eq("maid-uniform", "女僕裝展示", "MAID UNIFORM", 350, 8, "黑白圍裙配蕾絲邊"),
      eq("tea-trolley", "茶具推車", "TEA TROLLEY", 550, 11, "三層蛋糕架加銀茶壺"),
      eq("maid-cafe-table", "女僕咖啡桌", "CAFE TABLE", 850, 14, "心形椅背配蕾絲枱布"),
    ],
  },
  bunny: {
    type: "bunny", name: "兔女郎房", short: "兔女郎", en: "BUNNY",
    category: "costume", cost: 2800, capacity: 2, basePrice: 420,
    attention: 0.022, demand: 0.8, tier: 2, satBase: 4,
    floor: "#4e1e38", floorAlt: "#431a30", wall: "#66264a", wallDark: "#4e1e38",
    trim: "#ff8ab8", cardBg: "#262640",
    desc: "兔耳、兔女郎裝同雞尾酒吧，收費高但好惹注意。",
    equipment: [
      eq("bunny-ears", "兔耳展示", "BUNNY EARS", 600, 9, "粉紅兔耳頭箍排排企"),
      eq("bunny-suit", "兔女郎裝", "BUNNY SUIT", 950, 12, "黑色兔女郎裝配蝴蝶結"),
      eq("cocktail-bar", "雞尾酒吧", "COCKTAIL BAR", 1400, 15, "粉紅霓虹吧枱，調酒一流"),
    ],
  },
  robot: {
    type: "robot", name: "機器人房", short: "機器人", en: "ROBOT",
    category: "theme", cost: 3200, capacity: 2, basePrice: 460,
    attention: 0.02, demand: 0.75, tier: 2, satBase: 4,
    floor: "#1e3448", floorAlt: "#1a2c3e", wall: "#27455e", wallDark: "#1e3648",
    trim: "#4ed8e8", cardBg: "#262640",
    desc: "機器女僕、全息投影同充電座，未來感拉滿。",
    equipment: [
      eq("robot-maid", "機器女僕", "ROBOT MAID", 700, 9, "識得鞠躬打招呼嘅機器女僕"),
      eq("charging-dock", "充電座", "CHARGING DOCK", 1100, 12, "青色光環充電站"),
      eq("hologram", "全息投影", "HOLOGRAM", 1600, 15, "浮空全息屏幕，科幻到爆"),
    ],
  },
  office: {
    type: "office", name: "OL房", short: "OL", en: "OFFICE LADY",
    category: "daily", cost: 1800, capacity: 2, basePrice: 270,
    attention: 0.003, demand: 1.0, tier: 0, satBase: 0,
    floor: "#2e3644", floorAlt: "#28303c", wall: "#3c4656", wallDark: "#2e3644",
    trim: "#8ab8d8", cardBg: "#262640",
    desc: "辦公桌、套裝展示同夜景窗，低調唔惹注意。",
    equipment: [
      eq("office-desk", "辦公桌", "OFFICE DESK", 350, 8, "手提電腦加枱燈，扮工一流"),
      eq("office-chair", "辦公椅", "OFFICE CHAIR", 600, 11, "黑色皮辦公椅，碌嚟碌去"),
      eq("suit-rack", "OL套裝架", "SUIT STAND", 900, 14, "西裝套裙企喺模特上面"),
    ],
  },
  miko: {
    type: "miko", name: "巫女房", short: "巫女", en: "MIKO",
    category: "daily", cost: 1900, capacity: 2, basePrice: 280,
    attention: 0.005, demand: 0.95, tier: 0, satBase: 1,
    floor: "#4e2a26", floorAlt: "#432420", wall: "#63362e", wallDark: "#4c2a24",
    trim: "#e85a4a", cardBg: "#262640",
    desc: "小神社、燈籠同巫女服，清靜又治癒。",
    equipment: [
      eq("shrine-altar", "神社祭壇", "SHRINE ALTAR", 400, 8, "紅色小神壇，燭光搖曳"),
      eq("miko-outfit", "巫女服展示", "MIKO OUTFIT", 650, 11, "白衣紅袴，整齊企理"),
      eq("lantern-row", "燈籠排", "LANTERN ROW", 950, 14, "一排紙燈籠，暖笠笠"),
    ],
  },
  equestrian: {
    type: "equestrian", name: "馬術房", short: "馬術", en: "EQUESTRIAN",
    category: "costume", cost: 2600, capacity: 2, basePrice: 380,
    attention: 0.008, demand: 0.8, tier: 1, satBase: 3,
    floor: "#40301c", floorAlt: "#362818", wall: "#524026", wallDark: "#40301c",
    trim: "#d8a84e", cardBg: "#262640",
    desc: "馬鞍、馬靴同獎盃，貴族馬術風。",
    equipment: [
      eq("saddle-rack", "馬鞍架", "SADDLE RACK", 550, 8, "啡色皮馬鞍掛喺木架"),
      eq("riding-boots", "馬靴展示", "RIDING BOOTS", 900, 12, "黑色長馬靴配馬刺"),
      eq("trophy", "錦標獎盃", "TROPHY", 1300, 15, "金獎盃配紅藍綵帶"),
    ],
  },
  vacuum: {
    type: "vacuum", name: "真空床房", short: "真空床", en: "VACUUM BED",
    category: "theme", cost: 3400, capacity: 2, basePrice: 480,
    attention: 0.026, demand: 0.65, tier: 2, satBase: 5,
    floor: "#2a2438", floorAlt: "#241f30", wall: "#38304a", wallDark: "#2a2438",
    trim: "#b18cff", cardBg: "#262640",
    desc: "真空床設備專房，收費高，但最惹鄰里注意之一。",
    equipment: [
      eq("vacuum-bed", "真空床", "VACUUM BED", 750, 9, "黑色乳膠真空床連泵喉"),
      eq("vacuum-pump", "真空泵", "VACUUM PUMP", 1200, 13, "專業真空泵，錶板齊全"),
      eq("latex-sheet", "乳膠床單架", "LATEX SHEET", 1800, 16, "光澤乳膠床單繃喺架上面"),
    ],
  },
  vip: {
    type: "vip", name: "女王VIP房", short: "VIP", en: "QUEEN VIP",
    category: "queen", cost: 4200, capacity: 1, basePrice: 650,
    attention: 0.035, demand: 0.55, tier: 2, satBase: 0,
    floor: "#6e1424", floorAlt: "#5e1020", wall: "#7d1a2c", wallDark: "#58101e",
    trim: "#e8c268", cardBg: "#262640",
    desc: "女王寶座專屬房，收費最高，但最惹鄰里注意。",
    equipment: [
      eq("throne", "女王寶座", "THRONE", 900, 10, "深紅絨面配金邊寶座"),
      eq("curtain", "紅絨簾幕", "VELVET CURTAIN", 1400, 13, "拉埋簾就係另一個世界"),
      eq("champagne", "香檳塔", "CHAMPAGNE", 2000, 16, "開香檳慶祝，女王批准先有"),
    ],
  },
};

/** Catalogue order in the build menu. */
export const ROOM_TYPES: RoomType[] = [
  "standard", "stocking", "corset", "leather", "latex", "maid", "bunny",
  "robot", "office", "miko", "equestrian", "vacuum", "vip",
];

/**
 * Customer preference pick. Demand is weighted heavily toward room types
 * the player has actually built (so 13 types stay matchable), with a small
 * trickle of demand for unbuilt types as an expansion signal. Premium
 * (tier 2) demand grows with reputation; VIP gets an extra boost at
 * reputation 60+, as before.
 */
export function pickCustomerPref(
  rooms: Pick<Room, "type" | "w" | "h">[],
  reputation: number,
  roll: number = Math.random(),
): RoomType {
  const built = new Map<RoomType, number>();
  // A merged room counts by its footprint tiles, so a 2x2 salon
  // draws demand like the four rooms it was merged from.
  for (const r of rooms)
    built.set(r.type, (built.get(r.type) ?? 0) + (r.w ?? 1) * (r.h ?? 1));
  const weights = ROOM_TYPES.map((type) => {
    const def = ROOM_DEFS[type];
    const tierFactor =
      def.tier === 2
        ? Math.min(1.4, 0.45 + reputation / 90)
        : def.tier === 1
          ? 0.7 + reputation / 160
          : 1;
    const count = built.get(type) ?? 0;
    const builtFactor = count > 0 ? 9 + count * 2 : 0.32;
    const vipBoost = type === "vip" && reputation >= 60 ? 1.5 : 1;
    return def.demand * tierFactor * builtFactor * vipBoost;
  });
  const total = weights.reduce((s, w) => s + w, 0);
  let x = roll * total;
  for (let i = 0; i < ROOM_TYPES.length; i++) {
    x -= weights[i] ?? 0;
    if (x <= 0) return ROOM_TYPES[i] ?? "standard";
  }
  return ROOM_TYPES[ROOM_TYPES.length - 1] ?? "standard";
}
/**
 * Random events: tasteful, shop-management flavoured incidents tied
 * to the 13 room themes plus staff/queen/neighbours. Each pauses
 * time as a modal card with two choices; effects are real (money,
 * reputation, neighbour attention, cleanliness, free equipment,
 * guest flow) and monetary effects land in the day ledger as
 * eventNet. Triggered 1-2 times per game day at random progress
 * points, never consecutively the same event.
 */
export interface EventEffect {
  money?: number;
  rep?: number;
  attention?: number;
  /** Cleanliness change for every room. */
  cleanAll?: number;
  /** Cleanliness change for rooms of one type (all rooms if none built). */
  cleanType?: { type: RoomType; amount: number };
  /** Guests who immediately arrive at the entrance. */
  spawnGuests?: number;
  /** Seconds added to the next guest's arrival (quiet spell). */
  spawnDelay?: number;
  /** Free-install the cheapest missing equipment in a room of this
   *  type; +$250 supplier credit if no such room / all equipped. */
  grantEquipmentType?: RoomType;
}

export interface EventChoice {
  label: string;
  /** Short effect summary shown on the button. */
  summary: string;
  /** Log line after choosing. */
  result: string;
  effect: EventEffect;
}

export interface RandomEventDef {
  id: string;
  title: string;
  body: string;
  /** Character art on the card: a room character, a staff member, or the queen. */
  artType?: RoomType;
  artStaff?: "cleaner" | "receptionist";
  artQueen?: boolean;
  /** Theme room type; events for built types are picked more often. */
  roomType?: RoomType;
  choices: [EventChoice, EventChoice];
}

export const EVENT_DEFS: RandomEventDef[] = [
  {
    id: "stocking-restock-delay",
    title: "黑絲補貨延遲",
    body: "供應商話黑絲襪補貨要遲兩日先到，展示架開始見底。接待員問你點處理。",
    artType: "stocking", roomType: "stocking",
    choices: [
      { label: "加錢搵第二間供應商", summary: "-$350 · 黑絲房清潔+10", result: "事件：加急補貨到齊，黑絲展示架重新排滿。", effect: { money: -350, cleanType: { type: "stocking", amount: 10 } } },
      { label: "限量發售，製造話題", summary: "聲望+3 · 鄰里注意+6", result: "事件：限量黑絲引起話題，客人專登嚟睇。", effect: { rep: 3, attention: 6, spawnGuests: 1 } },
    ],
  },
  {
    id: "limited-stocking-arrival",
    title: "限量黑絲到貨",
    body: "一批限量版黑絲襪連高跟鞋套裝到貨，包裝精美到客人圍住睇。",
    artType: "stocking", roomType: "stocking",
    choices: [
      { label: "即刻上架兼做展示", summary: "+$450 · 鄰里注意+5", result: "事件：限量套裝賣出幾套，收入唔錯。", effect: { money: 450, attention: 5 } },
      { label: "留俾熟客，低調處理", summary: "聲望+4", result: "事件：熟客收到限量套裝，好評傳開。", effect: { rep: 4 } },
    ],
  },
  {
    id: "heel-repair",
    title: "高跟鞋鞋跟維修",
    body: "清潔員發現幾對展示高跟鞋鞋跟鬆咗，唔整好客人試鞋會危險。",
    artStaff: "cleaner", roomType: "stocking",
    choices: [
      { label: "即刻送去維修", summary: "-$220 · 全店清潔+6", result: "事件：鞋跟全部修好，展示區煥然一新。", effect: { money: -220, cleanAll: 6 } },
      { label: "收起壞鞋，之後先算", summary: "聲望-2", result: "事件：展示鞋少咗幾對，客人有啲失望。", effect: { rep: -2 } },
    ],
  },
  {
    id: "corset-order",
    title: "束腰蕾絲大訂單",
    body: "有位客人想訂造一整套束腰蕾絲禮服，趕住下星期要。",
    artType: "corset", roomType: "corset",
    choices: [
      { label: "接單，趕工完成", summary: "+$600 · 束腰房清潔-12", result: "事件：訂造禮服完成，客人俾足全數。", effect: { money: 600, cleanType: { type: "corset", amount: -12 } } },
      { label: "婉拒，介紹現貨款", summary: "聲望+3 · +$150", result: "事件：客人買咗現貨款，一樣滿意。", effect: { rep: 3, money: 150 } },
    ],
  },
  {
    id: "leather-care-day",
    title: "皮革保養日",
    body: "皮褸同長靴要上油保養，唔係會乾裂。師傅今日有空檔。",
    artType: "leather", roomType: "leather",
    choices: [
      { label: "請師傅全面保養", summary: "-$300 · 皮革房清潔+25", result: "事件：皮革保養完成，成間房都係皮香。", effect: { money: -300, cleanType: { type: "leather", amount: 25 } } },
      { label: "自己簡單抹吓", summary: "皮革房清潔+8", result: "事件：簡單保養咗，勉強過關。", effect: { cleanType: { type: "leather", amount: 8 } } },
    ],
  },
  {
    id: "latex-care-day",
    title: "乳膠衣保養日",
    body: "乳膠全身衣要拋光上光，先保持到反光效果。保養台排晒隊。",
    artType: "latex", roomType: "latex",
    choices: [
      { label: "全套拋光保養", summary: "-$320 · 乳膠房清潔+25 · 聲望+2", result: "事件：乳膠衣拋光到反光，客人讚不絕口。", effect: { money: -320, cleanType: { type: "latex", amount: 25 }, rep: 2 } },
      { label: "只做基本清潔", summary: "乳膠房清潔+10", result: "事件：基本保養完成，光澤差少少。", effect: { cleanType: { type: "latex", amount: 10 } } },
    ],
  },
  {
    id: "maid-cafe-special",
    title: "女僕咖啡特別服務",
    body: "女僕提議今日搞下午茶特別服務，親手沖咖啡俾客人。",
    artType: "maid", roomType: "maid",
    choices: [
      { label: "批准，宣傳出去", summary: "-$180 · 招來3位客人 · 聲望+2", result: "事件：女僕下午茶大受歡迎，客人排隊入嚟。", effect: { money: -180, spawnGuests: 3, rep: 2 } },
      { label: "低調招待熟客", summary: "+$260", result: "事件：熟客下午茶收費理想。", effect: { money: 260 } },
    ],
  },
  {
    id: "bunny-promo-day",
    title: "兔女郎宣傳日",
    body: "兔女郎想喺門口派傳單宣傳，效果好但會惹鄰里注意。",
    artType: "bunny", roomType: "bunny",
    choices: [
      { label: "去啦，熱鬧啲", summary: "招來4位客人 · 鄰里注意+12", result: "事件：宣傳大成功，客人湧入，但鄰里開始留意。", effect: { spawnGuests: 4, attention: 12 } },
      { label: "改做網上宣傳", summary: "-$200 · 招來2位客人 · 鄰里注意+3", result: "事件：網上宣傳效果唔錯，又唔惹注意。", effect: { money: -200, spawnGuests: 2, attention: 3 } },
    ],
  },
  {
    id: "robot-system-update",
    title: "機器人系統更新",
    body: "機器女僕要更新系統，更新期間要停機一陣，之後服務會更流暢。",
    artType: "robot", roomType: "robot",
    choices: [
      { label: "即刻更新", summary: "-$400 · 機器人房免費裝備/補貼", result: "事件：系統更新完成，機器女僕仲順手升級咗設備。", effect: { money: -400, grantEquipmentType: "robot" } },
      { label: "延遲更新", summary: "聲望-2 · 客人流減慢", result: "事件：機器女僕反應慢咗，客人等得耐。", effect: { rep: -2, spawnDelay: 8 } },
    ],
  },
  {
    id: "office-buyout",
    title: "OL客人包場",
    body: "一班OL客人想包起成間OL房搞小型聚會，出價唔錯。",
    artType: "office", roomType: "office",
    choices: [
      { label: "接受包場", summary: "+$700 · OL房清潔-18", result: "事件：包場聚會完滿結束，收入可觀。", effect: { money: 700, cleanType: { type: "office", amount: -18 } } },
      { label: "只接受半場", summary: "+$320 · 聲望+2", result: "事件：半場聚會，唔影響其他客人。", effect: { money: 320, rep: 2 } },
    ],
  },
  {
    id: "miko-purification",
    title: "巫女淨化儀式",
    body: "巫女提議為成間工房做淨化儀式，話可以令客人心情平靜。",
    artType: "miko", roomType: "miko",
    choices: [
      { label: "舉行儀式", summary: "-$250 · 全店清潔+15 · 鄰里注意-8", result: "事件：淨化儀式完成，工房清靜咗，鄰里都冇咁留意。", effect: { money: -250, cleanAll: 15, attention: -8 } },
      { label: "簡單祈福就得", summary: "全店清潔+5 · 聲望+1", result: "事件：簡單祈福，客人覺得好治癒。", effect: { cleanAll: 5, rep: 1 } },
    ],
  },
  {
    id: "equestrian-gear-check",
    title: "馬術裝備檢查",
    body: "馬鞍同馬靴要做安全檢查，檢查員今日可以嚟。",
    artType: "equestrian", roomType: "equestrian",
    choices: [
      { label: "全面檢查兼維修", summary: "-$280 · 馬術房免費裝備/補貼 · 聲望+2", result: "事件：裝備檢查合格，仲添置咗新裝備。", effect: { money: -280, grantEquipmentType: "equestrian", rep: 2 } },
      { label: "自己檢查吓", summary: "馬術房清潔+6", result: "事件：自己檢查咗，應該冇問題……", effect: { cleanType: { type: "equestrian", amount: 6 } } },
    ],
  },
  {
    id: "vacuum-pump-repair",
    title: "真空床泵維修",
    body: "真空泵有啲雜音，維修師傅話唔整會越嚟越大聲。",
    artType: "vacuum", roomType: "vacuum",
    choices: [
      { label: "即刻維修", summary: "-$450 · 鄰里注意-6 · 真空床房清潔+10", result: "事件：真空泵修好，安靜返晒。", effect: { money: -450, attention: -6, cleanType: { type: "vacuum", amount: 10 } } },
      { label: "頂住先", summary: "鄰里注意+10 · 聲望-2", result: "事件：泵聲越嚟越大，鄰里開始投訴。", effect: { attention: 10, rep: -2 } },
    ],
  },
  {
    id: "vip-special-request",
    title: "VIP客人特別要求",
    body: "VIP客人想預訂女王VIP房，仲要求準備香檳同紅絨簾幕佈置。",
    artType: "vip", roomType: "vip",
    choices: [
      { label: "全力準備", summary: "-$500 · +聲望5 · 招來1位客人", result: "事件：VIP客人非常滿意，仲介紹朋友嚟。", effect: { money: -500, rep: 5, spawnGuests: 1 } },
      { label: "標準招待", summary: "+$300", result: "事件：VIP客人照常消費，冇特別驚喜。", effect: { money: 300 } },
    ],
  },
  {
    id: "queen-surprise-inspection",
    title: "女王突擊巡查",
    body: "明日香女王大人突然嚟巡查，企喺接待房望住你。表現好有獎，唔好就……",
    artQueen: true, roomType: "vip",
    choices: [
      { label: "即刻全店大掃除迎接", summary: "-$200 · 全店清潔+20 · 聲望+3", result: "事件：女王巡查滿意，讚你識做。", effect: { money: -200, cleanAll: 20, rep: 3 } },
      { label: "照常營業，俾主人睇真實一面", summary: "聲望+1 · 鄰里注意-4", result: "事件：女王話你老實，勉強合格。", effect: { rep: 1, attention: -4 } },
    ],
  },
  {
    id: "neighbour-noise-complaint",
    title: "鄰里投訴噪音",
    body: "鄰里投訴工房夜晚太嘈，接待員已經喺度安撫緊。",
    artStaff: "receptionist",
    choices: [
      { label: "送禮道歉，保證改善", summary: "-$300 · 鄰里注意-18", result: "事件：鄰里接受道歉，注意度大降。", effect: { money: -300, attention: -18 } },
      { label: "解釋係正常營業", summary: "鄰里注意+8", result: "事件：鄰里唔接受解釋，更加留意工房。", effect: { attention: 8 } },
    ],
  },
  {
    id: "cleaner-found-heel",
    title: "清潔員發現遺留高跟鞋",
    body: "清潔員喺房間角落發現一對客人遺留嘅高跟鞋，款式好特別。",
    artStaff: "cleaner", roomType: "stocking",
    choices: [
      { label: "聯絡客人認領", summary: "聲望+4 · +$120謝禮", result: "事件：客人認領返高跟鞋，仲俾咗謝禮。", effect: { rep: 4, money: 120 } },
      { label: "放入展示櫃", summary: "黑絲房免費裝備/補貼 · 鄰里注意+4", result: "事件：遺留高跟鞋變成展示品，吸引客人圍觀。", effect: { grantEquipmentType: "stocking", attention: 4 } },
    ],
  },
  {
    id: "standard-tour-group",
    title: "普通客房旅行團查詢",
    body: "有旅行團查詢普通客房團體價，想一次過訂幾間。",
    artType: "standard", roomType: "standard",
    choices: [
      { label: "俾團體優惠", summary: "+$550 · 招來3位客人 · 普通房清潔-10", result: "事件：旅行團入住，普通客房爆滿。", effect: { money: 550, spawnGuests: 3, cleanType: { type: "standard", amount: -10 } } },
      { label: "維持正價", summary: "聲望+2", result: "事件：旅行團考慮中，工房口碑唔錯。", effect: { rep: 2 } },
    ],
  },
];

export const EVENT_IDS = new Set(EVENT_DEFS.map((e) => e.id));

/** Daily event schedule: 1-2 events, first at a random daytime point. */
export function scheduleEventDay(): { quota: number; nextAt: number } {
  return {
    quota: Math.random() < 0.55 ? 2 : 1,
    nextAt: 0.16 + Math.random() * 0.26,
  };
}

/** Pick the next event: never the same as last time, built-room themes favoured. */
export function pickRandomEvent(
  rooms: Pick<Room, "type">[],
  lastEventId: string | null,
): RandomEventDef {
  const built = new Set(rooms.map((r) => r.type));
  const pool = EVENT_DEFS.filter((e) => e.id !== lastEventId);
  const weights = pool.map((e) =>
    e.roomType && built.has(e.roomType) ? 3 : 1,
  );
  const total = weights.reduce((s, w) => s + w, 0);
  let x = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i] ?? 0;
    if (x <= 0) return pool[i] ?? (EVENT_DEFS[0] as RandomEventDef);
  }
  return pool[pool.length - 1] ?? (EVENT_DEFS[0] as RandomEventDef);
}

/**
 * Free-text event responses: the player types their own action and
 * the system judges it deterministically (same event + same text =
 * same verdict, apart from the repeat-use penalty). Intent keywords
 * (Cantonese / Chinese / English) are scored against the event's
 * kind, plus detail/effort, money actually committed (a typed $
 * amount is capped by the balance), tone, and event-relevant
 * creativity. Tiers run 大成功/成功/平平/失敗/大失敗 with effects
 * balanced against the preset choices: a specific, generous,
 * on-topic plan can beat both presets; rude, cheap or gibberish
 * answers do worse. Bribery is a deterministic gamble.
 */
export type EventJudgeTier = "大成功" | "成功" | "平平" | "失敗" | "大失敗";

export interface EventJudgement {
  tier: EventJudgeTier;
  score: number;
  breakdown: {
    sincerity: number;
    investment: number;
    creativity: number;
    attitude: number;
  };
  narrative: string;
  queenLine: string;
  effect: EventEffect;
  /** Human-readable effect summary, e.g. "-$500 · 聲望+5 · 鄰里注意-19". */
  summary: string;
  /** Itemised costs the plan commits to, e.g. ["賠償 $500", "維修工程 $200"]. */
  costNotes: string[];
  intentLabels: string[];
  spend: number;
  confused: boolean;
}

type EventKind =
  | "complaint"
  | "opportunity"
  | "maintenance"
  | "promo"
  | "service"
  | "queen"
  | "supply";

/** Every event tagged by kind + the words that make a plan on-topic. */
const EVENT_JUDGE_TAGS: Record<string, { kind: EventKind; keywords: string[] }> = {
  "stocking-restock-delay": { kind: "supply", keywords: ["黑絲", "絲襪", "供應商", "補貨", "展示架", "存貨"] },
  "limited-stocking-arrival": { kind: "opportunity", keywords: ["限量", "黑絲", "高跟鞋", "套裝", "上架", "展示"] },
  "heel-repair": { kind: "maintenance", keywords: ["高跟鞋", "鞋跟", "維修", "試鞋", "安全"] },
  "corset-order": { kind: "opportunity", keywords: ["束腰", "蕾絲", "禮服", "訂造", "趕工", "訂單"] },
  "leather-care-day": { kind: "maintenance", keywords: ["皮革", "皮褸", "長靴", "保養", "上油"] },
  "latex-care-day": { kind: "maintenance", keywords: ["乳膠", "全身衣", "拋光", "保養", "反光"] },
  "maid-cafe-special": { kind: "promo", keywords: ["女僕", "咖啡", "下午茶", "蛋糕"] },
  "bunny-promo-day": { kind: "promo", keywords: ["兔女郎", "傳單", "宣傳", "門口"] },
  "robot-system-update": { kind: "maintenance", keywords: ["機器人", "機器女僕", "系統", "更新"] },
  "office-buyout": { kind: "opportunity", keywords: ["ol", "包場", "聚會", "辦公室"] },
  "miko-purification": { kind: "service", keywords: ["巫女", "淨化", "儀式", "祈福", "神社"] },
  "equestrian-gear-check": { kind: "maintenance", keywords: ["馬術", "馬鞍", "馬靴", "檢查", "安全"] },
  "vacuum-pump-repair": { kind: "maintenance", keywords: ["真空床", "真空泵", "雜音", "維修", "安靜"] },
  "vip-special-request": { kind: "opportunity", keywords: ["vip", "香檳", "簾幕", "女王", "紅絨"] },
  "queen-surprise-inspection": { kind: "queen", keywords: ["女王", "主人", "巡查", "打掃", "迎接"] },
  "neighbour-noise-complaint": { kind: "complaint", keywords: ["鄰里", "鄰居", "噪音", "夜晚", "安靜", "隔音", "音量"] },
  "cleaner-found-heel": { kind: "service", keywords: ["高跟鞋", "遺留", "認領", "客人", "失物"] },
  "standard-tour-group": { kind: "opportunity", keywords: ["旅行團", "普通客房", "團體", "優惠", "入住"] },
};

type IntentKey =
  | "apologise" | "gift" | "money" | "explain" | "promise" | "fix"
  | "invite" | "discount" | "ignore" | "argue" | "bribe" | "authority"
  | "queen" | "fetish" | "hire" | "closeEarly" | "clean" | "promote"
  | "accept" | "safety";

const INTENT_DEFS: { key: IntentKey; label: string; words: string[] }[] = [
  { key: "apologise", label: "道歉", words: ["道歉", "對唔住", "唔好意思", "賠罪", "鞠躬", "sorry", "apolog"] },
  { key: "gift", label: "送禮", words: ["送禮", "禮物", "送蛋糕", "蛋糕", "送花", "鮮花", "請飲", "請食", "請佢飲", "請佢食", "慰問", "手信", "gift"] },
  { key: "money", label: "金錢賠償", words: ["賠償", "賠錢", "退款", "退錢", "俾錢", "支付", "補償", "compensation", "refund"] },
  { key: "explain", label: "解釋溝通", words: ["解釋", "商量", "傾吓", "傾下", "坐低傾", "談判", "溝通", "說明", "交代", "講清楚", "傾掂", "協調", "安撫", "negotiate", "explain", "talk to", "visit", "meet"] },
  { key: "promise", label: "承諾改善", words: ["保證", "承諾", "改善", "以後唔會", "唔會再", "改進", "promise", "improve"] },
  { key: "fix", label: "維修處理", words: ["修理", "維修", "整好", "修好", "隔音", "更換", "換過", "安裝", "加裝", "處理好", "fix", "repair"] },
  { key: "invite", label: "邀請體驗", words: ["邀請", "免費體驗", "免費試", "試玩", "參觀", "入嚟睇", "請佢入嚟", "invite", "free trial"] },
  { key: "discount", label: "優惠折扣", words: ["折扣", "優惠", "打折", "半價", "免費", "discount"] },
  { key: "ignore", label: "唔理會", words: ["唔理", "唔管", "冇所謂", "無所謂", "拒絕", "唔做", "隨便佢", "打發", "ignore", "refuse"] },
  { key: "argue", label: "爭吵威脅", words: ["收聲", "閉嘴", "鬧佢", "鬧返", "吵", "威脅", "恐嚇", "打佢", "報復", "廢物", "垃圾", "滾開", "死開", "關佢咩事", "關你咩事", "threaten", "insult"] },
  { key: "bribe", label: "私下塞錢", words: ["賄賂", "塞錢", "封口費", "私下俾", "唔好出聲", "當冇事發生", "bribe", "hush money"] },
  { key: "authority", label: "報警/律師", words: ["警察", "報警", "律師", "法律", "投訴部門", "消委會", "police", "lawyer"] },
  { key: "queen", label: "女王出面", words: ["女王", "主人出面", "請主人", "明日香", "queen"] },
  { key: "fetish", label: "主題創意", words: ["黑絲", "絲襪", "高跟鞋", "乳膠", "皮革", "女僕", "兔女郎", "巫女", "束腰", "真空床", "機器女僕", "制服", "時裝騷", "走秀", "合照", "茶會", "派對", "表演", "cosplay"] },
  { key: "hire", label: "增聘人手", words: ["請人", "招聘", "加人手", "增聘", "請清潔", "請接待", "請師傅", "hire", "staff"] },
  { key: "closeEarly", label: "提早收工", words: ["提早關門", "早啲收工", "提早收工", "停業", "關門一日", "close early"] },
  { key: "clean", label: "清潔打掃", words: ["清潔", "打掃", "大掃除", "消毒", "抹乾淨", "clean"] },
  { key: "promote", label: "宣傳推廣", words: ["宣傳", "廣告", "傳單", "社交媒體", "出post", "推廣", "promote"] },
  { key: "accept", label: "接單趕工", words: ["接單", "趕工", "加班", "上架", "接受", "照做", "即刻做", "accept"] },
  { key: "safety", label: "安全檢查", words: ["安全", "檢查", "合格", "質量", "safety"] },
];

/** How well each intent fits each event kind (negative = makes it worse). */
const KIND_FIT: Record<EventKind, Partial<Record<IntentKey, number>>> = {
  complaint: { apologise: 16, gift: 11, money: 12, explain: 9, promise: 13, fix: 12, invite: 5, discount: 4, ignore: -16, argue: -26, bribe: -6, authority: -4, queen: 9, fetish: 2, hire: 3, closeEarly: 11, clean: 4, promote: -4, safety: 3 },
  opportunity: { apologise: 2, gift: 5, money: 3, explain: 6, promise: 8, fix: 4, invite: 12, discount: 9, ignore: -14, argue: -20, bribe: -8, authority: -6, queen: 10, fetish: 12, hire: 6, closeEarly: -10, clean: 5, promote: 12, accept: 16, safety: 4 },
  maintenance: { apologise: 3, gift: 2, money: 8, explain: 4, promise: 9, fix: 17, invite: 2, discount: 1, ignore: -15, argue: -18, bribe: -6, authority: -2, queen: 5, fetish: 6, hire: 10, closeEarly: 4, clean: 12, promote: -3, accept: 8, safety: 14 },
  promo: { apologise: 1, gift: 8, money: 5, explain: 5, promise: 5, fix: 2, invite: 14, discount: 11, ignore: -12, argue: -18, bribe: -8, authority: -8, queen: 11, fetish: 14, hire: 5, closeEarly: -12, clean: 6, promote: 17, accept: 10, safety: 2 },
  service: { apologise: 10, gift: 10, money: 8, explain: 10, promise: 10, fix: 8, invite: 11, discount: 8, ignore: -14, argue: -22, bribe: -8, authority: -4, queen: 9, fetish: 10, hire: 7, closeEarly: -2, clean: 9, promote: 7, accept: 9, safety: 6 },
  queen: { apologise: 12, gift: 9, money: 6, explain: 8, promise: 12, fix: 8, invite: 6, discount: 2, ignore: -18, argue: -30, bribe: -14, authority: -10, queen: 16, fetish: 10, hire: 6, closeEarly: -6, clean: 15, promote: 4, accept: 10, safety: 6 },
  supply: { apologise: 6, gift: 4, money: 12, explain: 9, promise: 10, fix: 10, invite: 6, discount: 7, ignore: -13, argue: -18, bribe: -7, authority: -3, queen: 7, fetish: 8, hire: 8, closeEarly: 2, clean: 6, promote: 9, accept: 12, safety: 5 },
};

const THEME_WORDS: Partial<Record<RoomType, string[]>> = {
  standard: ["普通客房", "客房"],
  stocking: ["黑絲", "絲襪", "高跟鞋"],
  corset: ["束腰", "蕾絲"],
  leather: ["皮革", "皮褸", "長靴"],
  latex: ["乳膠", "全身衣"],
  maid: ["女僕", "咖啡"],
  bunny: ["兔女郎"],
  robot: ["機器人", "機器女僕"],
  office: ["ol", "辦公室", "制服"],
  miko: ["巫女", "神社"],
  equestrian: ["馬術", "馬靴", "馬鞍"],
  vacuum: ["真空床", "真空泵"],
  vip: ["vip", "女王", "香檳"],
};

export function normalizeCustomEventText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const CN_DIGIT: Record<string, number> = {
  一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

/** Parse a money amount the player typed ($500 / 500蚊 / 賠五百). */
function parseTypedAmount(text: string): number | null {
  const digitPatterns = [
    /\$\s*([\d,]+)/,
    /([\d,]+)\s*(?:蚊|元|hkd|dollars?)/i,
    /(?:賠償|賠|俾|付|支付|補償|塞|封)\s*\$?\s*([\d,]+)/,
  ];
  for (const re of digitPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const v = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(v) && v > 0) return Math.round(v);
    }
  }
  const cn = text.match(
    /(?:賠償|賠|俾|付|補償|塞|\$)?\s*([一兩二三四五六七八九])\s*(千|百)\s*(?:([一兩二三四五六七八九])\s*百)?\s*(?:蚊|元)?/,
  );
  if (cn?.[1] && cn[2] && /(蚊|元|賠償|賠|俾|付|補償|塞|\$)/.test(text)) {
    const base = (CN_DIGIT[cn[1]] ?? 0) * (cn[2] === "千" ? 1000 : 100);
    const extra = cn[3] ? (CN_DIGIT[cn[3]] ?? 0) * 100 : 0;
    if (base + extra > 0) return base + extra;
  }
  return null;
}

/** Short effect summary for a judged (or any) event effect. */
export function eventEffectSummary(fx: EventEffect): string {
  const parts: string[] = [];
  if (fx.money) parts.push(`${fx.money > 0 ? "+" : "-"}$${Math.abs(fx.money).toLocaleString()}`);
  if (fx.rep) parts.push(`聲望${fx.rep > 0 ? "+" : ""}${fx.rep}`);
  if (fx.attention) parts.push(`鄰里注意${fx.attention > 0 ? "+" : ""}${fx.attention}`);
  const clean = fx.cleanAll ?? fx.cleanType?.amount;
  if (clean) parts.push(`清潔${clean > 0 ? "+" : ""}${clean}`);
  if (fx.spawnGuests) parts.push(`招來${fx.spawnGuests}位客人`);
  if (fx.spawnDelay) parts.push("客人流減慢");
  if (fx.grantEquipmentType) parts.push("免費裝備/補貼");
  return parts.length > 0 ? parts.join(" · ") : "冇乜變化";
}

const TIER_QUEEN_LINE: Record<EventJudgeTier, string> = {
  大成功: "哼，今次做得唔錯吖，nico。主人俾你合格以上，唔准驕傲。",
  成功: "唔……算你識做啦，nico。繼續保持，聽到未？",
  平平: "就咁？nico，你嘅做法平平無奇咋喎。下次俾啲心機。",
  失敗: "nico！咁都搞唔掂？主人好失望，即刻檢討。",
  大失敗: "nico！！你係咪想拆咗主人間工房？罰你，冇得駁嘴。",
};

const TIER_OPENING: Record<EventJudgeTier, string> = {
  大成功: "做法對症下藥，執行得又快又靚，對方完全被打動。",
  成功: "做法合理又夠誠意，事情順利解決。",
  平平: "做法唔算差，但未夠打動人，事情勉強過關。",
  失敗: "做法未解決到問題，對方唔太買賬。",
  大失敗: "做法完全搞砸咗，事情越鬧越大。",
};

/**
 * Judge a player's free-text response to a random event.
 * `balance` caps any typed $ amount; `repeatCount` is how many
 * times the identical text was used before (diminishing returns).
 */
export function judgeCustomEvent(
  event: RandomEventDef,
  rawText: string,
  balance: number,
  repeatCount: number,
): EventJudgement {
  const text = normalizeCustomEventText(rawText);
  const tags = EVENT_JUDGE_TAGS[event.id] ?? { kind: "service" as EventKind, keywords: [] };
  const kind = tags.kind;
  const matched = INTENT_DEFS.filter((d) => d.words.some((w) => text.includes(w)));
  const has = (k: IntentKey) => matched.some((d) => d.key === k);
  const intentLabels = matched.map((d) => d.label);

  // A typed $ amount is itself a money intent (or a charged price),
  // even without the word 賠償.
  const typedAmountEarly = parseTypedAmount(text);
  const chargeEarly =
    typedAmountEarly !== null &&
    (tags.kind === "opportunity" || tags.kind === "promo") &&
    /(收|賣|售價|定價|收費)/.test(text) &&
    !/(賠償|賠|退款)/.test(text);
  if (typedAmountEarly !== null && !chargeEarly && !has("money")) {
    const def = INTENT_DEFS.find((d) => d.key === "money");
    if (def) matched.push(def);
  }
  if (chargeEarly && !has("accept")) {
    const def = INTENT_DEFS.find((d) => d.key === "accept");
    if (def) matched.push(def);
  }
  intentLabels.splice(0, intentLabels.length, ...matched.map((d) => d.label));

  // Gibberish / near-empty: nobody understands what was meant.
  const meaningful = text.replace(/[\s\p{P}\p{S}]/gu, "");
  const repeatedChars = meaningful.length >= 4 && new Set(meaningful).size <= 2;
  const hasCjk = /[\u3400-\u9fff]/.test(text);
  const latinGibberish =
    !hasCjk && text.split(/\s+/).every((t) => t.replace(/[^a-z]/g, "").length <= 4);
  if (
    matched.length === 0 &&
    (meaningful.length < 10 || repeatedChars || latinGibberish)
  ) {
    const effect: EventEffect = { rep: -1, attention: 4 };
    return {
      tier: "失敗",
      score: 28,
      breakdown: { sincerity: 15, investment: 5, creativity: 10, attitude: 40 },
      narrative: "對方聽到一頭霧水，完全唔明你想點。事情拖住冇解決，仲俾人覺得工房唔專業。",
      queenLine: TIER_QUEEN_LINE["失敗"],
      effect,
      summary: eventEffectSummary(effect),
      costNotes: [],
      intentLabels: [],
      spend: 0,
      confused: true,
    };
  }

  // Money: a typed amount is spend (capped by balance), unless it is
  // clearly a price being charged on an opportunity event.
  const typedAmount = typedAmountEarly;
  const isCharge = chargeEarly;
  const notes: string[] = [];
  const costNotes: string[] = [];
  let spend = 0;
  if (typedAmount !== null && !isCharge) {
    spend = Math.min(typedAmount, Math.max(0, balance), 2000);
    costNotes.push(`${has("bribe") ? "私下塞錢" : "賠償/支出"} $${spend.toLocaleString()}`);
    if (typedAmount > spend) {
      notes.push(
        balance < typedAmount
          ? `你開口就係 $${typedAmount.toLocaleString()}，但存款唔夠，實際只俾到 $${spend.toLocaleString()}。`
          : "金額大到離譜，系統只計上限嗰部分，唔好亂咁揮霍。",
      );
    }
  }
  // Implied costs for plans that commit resources without naming a price.
  const implied: [IntentKey, number, string][] = [
    ["gift", 150, "禮物"],
    ["invite", 100, "免費體驗"],
    ["hire", 300, "增聘人手"],
    ["fix", 200, "維修工程"],
    ["closeEarly", 200, "提早收工損失"],
    ["clean", 80, "清潔用品"],
    ["promote", 150, "宣傳開支"],
  ];
  for (const [key, cost, label] of implied) {
    if (!has(key)) continue;
    if (key === "gift" && typedAmount !== null && !isCharge) continue;
    spend += cost;
    costNotes.push(`${label} $${cost}`);
  }
  spend = Math.min(spend, 2500);

  // Detail / effort: length, clauses, concrete specifics.
  const clauses = text.split(/[，,、；;。]/).filter((s) => s.trim().length >= 2).length;
  let detail = 0;
  if (text.length >= 60) detail += 8;
  else if (text.length >= 35) detail += 6;
  else if (text.length >= 20) detail += 4;
  else if (text.length >= 10) detail += 2;
  if (clauses >= 3) detail += 4;
  else if (clauses === 2) detail += 2;
  if (/(\d+\s*(點|時|分鐘|日|星期)|今晚|聽日|即刻|親自)/.test(text)) detail += 3;
  detail = Math.min(detail, 14);

  const relevantHits = tags.keywords.filter((w) => text.includes(w)).length;
  const themeWords = event.roomType ? (THEME_WORDS[event.roomType] ?? []) : [];
  const fetishRelevant = has("fetish") && themeWords.some((w) => text.includes(w));
  const polite = /(請|唔該|多謝|麻煩|親自|誠意)/.test(text);

  // Breakdown scores.
  const spendScore =
    spend >= 1000 ? 45 : spend >= 500 ? 38 : spend >= 300 ? 30
    : spend >= 150 ? 22 : spend >= 50 ? 14 : spend > 0 ? 6 : 0;
  const sincerity = clamp(
    28 + (has("apologise") ? 26 : 0) + (has("promise") ? 18 : 0) +
      (has("explain") ? 14 : 0) + (has("gift") ? 10 : 0) + detail +
      (polite ? 6 : 0) - (has("ignore") ? 26 : 0) - (has("argue") ? 32 : 0) -
      (has("bribe") ? 12 : 0),
    0, 100,
  );
  const investment = clamp(
    12 + spendScore + (has("hire") ? 16 : 0) + (has("accept") ? 12 : 0) +
      (has("closeEarly") ? 12 : 0) + detail,
    0, 100,
  );
  const creativity = clamp(
    18 + (fetishRelevant ? 32 : has("fetish") ? 15 : 0) +
      (has("queen") ? 18 : 0) + (has("invite") ? 12 : 0) +
      (matched.length >= 4 ? 15 : matched.length === 3 ? 10 : matched.length === 2 ? 5 : 0) +
      Math.min(12, relevantHits * 4) - repeatCount * 15,
    0, 100,
  );
  const attitude = clamp(
    62 + (polite ? 12 : 0) + (has("apologise") ? 12 : 0) -
      (has("argue") ? 42 : 0) - (has("ignore") ? 24 : 0) -
      (has("bribe") ? 16 : 0) - (has("authority") ? 8 : 0),
    0, 100,
  );

  // Overall: intent fit for this event kind is the biggest factor.
  const fitRaw = matched.reduce((s, d) => s + (KIND_FIT[kind][d.key] ?? 2), 0);
  const fit = clamp(fitRaw, -45, 46);
  let score =
    16 + fit + detail + Math.min(10, relevantHits * 3) +
    (sincerity * 0.3 + investment * 0.25 + creativity * 0.2 + attitude * 0.25) * 0.28 +
    (hashText(`${event.id}:${text}`) % 9) - 4;
  if (matched.length === 0) score -= 12;
  // Cheapskate compensation reads as an insult.
  const cheap =
    typedAmount !== null && !isCharge && typedAmount < 80 &&
    (kind === "complaint" || kind === "service" || has("money"));
  if (cheap) {
    score -= 16;
    notes.push(`只俾 $${typedAmount} 就想打發人，對方覺得你冇誠意，仲嬲過之前。`);
  }
  if (repeatCount > 0) {
    score -= Math.min(45, repeatCount * 18);
    notes.push("同一招已經用過，今次冇咁靈喇——下次諗過第二種做法啦。");
  }
  if (has("argue")) score = Math.min(score, 38);
  if (has("ignore") && !has("apologise") && !has("explain")) score = Math.min(score, 48);
  // Merely ignoring, or calling in police/lawyers, is a failure —
  // not a catastrophe with a fine.
  if (has("ignore") && !has("argue")) score = Math.max(score, 28);
  if (has("authority") && !has("argue")) score = Math.max(score, 34);
  score = Math.round(clamp(score, 2, 98));

  let tier: EventJudgeTier =
    score >= 78 ? "大成功" : score >= 58 ? "成功" : score >= 42 ? "平平"
    : score >= 26 ? "失敗" : "大失敗";

  // Bribery is a gamble: deterministic coin flip from the text hash.
  let bribeWorked: boolean | null = null;
  if (has("bribe")) {
    bribeWorked = hashText(`bribe:${event.id}:${text}`) % 100 < 45;
    if (bribeWorked) {
      tier = score >= 58 ? "成功" : "平平";
      score = Math.max(score, 45);
      notes.push("對方收咗錢，暫時收聲……但呢種事傳出去就大鑊，聲望有啲損傷。");
    } else {
      tier = "大失敗";
      score = Math.min(score, 20);
      notes.push("對方唔單止唔收，仲話要公開你塞錢嘅事，鄰里即刻議論紛紛！");
    }
  }

  // Effects by tier, shaped by event kind.
  const tierBase: Record<EventJudgeTier, { rep: number; att: number; clean: number; bonus: number; spawn: number }> = {
    大成功: { rep: 5, att: -12, clean: 12, bonus: 450, spawn: 3 },
    成功: { rep: 3, att: -7, clean: 8, bonus: 220, spawn: 2 },
    平平: { rep: 1, att: -2, clean: 3, bonus: 0, spawn: 0 },
    失敗: { rep: -2, att: 6, clean: -4, bonus: 0, spawn: 0 },
    大失敗: { rep: -5, att: 14, clean: -8, bonus: 0, spawn: 0 },
  };
  const base = tierBase[tier];
  let rep = base.rep;
  let att = base.att;
  let clean = base.clean;
  let bonus =
    kind === "opportunity" || kind === "promo" ? base.bonus
    : kind === "service" ? Math.round(base.bonus * 0.3)
    : 0;
  let spawn =
    kind === "promo" ? base.spawn
    : kind === "opportunity" ? Math.max(0, base.spawn - 1)
    : kind === "service" && tier === "大成功" ? 1 : 0;
  if (kind === "promo") att = Math.round(att / 2);
  if (kind === "complaint") { att = Math.round(att * 1.6); clean = Math.round(clean / 2); }
  if (kind === "maintenance" || kind === "supply") { clean = Math.round(clean * 1.5); att = Math.round(att / 2); }
  if (kind === "opportunity") { att = Math.round(att / 2); clean = Math.round(clean / 2); }
  if (kind === "queen") rep = Math.round(rep * 1.4);
  if (kind === "promo" && (has("promote") || has("invite")) && (tier === "大成功" || tier === "成功")) {
    att += 4;
    notes.push("宣傳做得熱鬧，鄰里都留意到工房。");
  }
  if (has("authority") && kind === "complaint" && tier !== "大失敗") {
    att -= 6;
    rep -= 2;
    notes.push("搬出警察律師嚇到對方收聲，但街坊覺得工房好惡，聲望受損。");
  }
  if (bribeWorked === true) { att = -16; rep = Math.min(rep, -2); bonus = 0; spawn = 0; clean = 0; }
  if (bribeWorked === false) { att = 18; rep = -5; bonus = 0; spawn = 0; }

  const chargeIncome =
    isCharge && typedAmount !== null
      ? Math.round(Math.min(typedAmount, 700) * (tier === "大成功" ? 1 : tier === "成功" ? 0.7 : tier === "平平" ? 0.3 : 0))
      : 0;
  if (chargeIncome > 0) bonus = Math.round(bonus / 2);
  const fine = tier === "大失敗" ? 150 : 0;
  const netMoney = bonus + chargeIncome - spend - fine;

  const effect: EventEffect = {};
  if (netMoney !== 0) effect.money = netMoney;
  if (rep !== 0) effect.rep = rep;
  if (att !== 0) effect.attention = att;
  if (clean !== 0) {
    if (event.roomType) effect.cleanType = { type: event.roomType, amount: clean };
    else effect.cleanAll = clean;
  }
  if (spawn > 0) effect.spawnGuests = spawn;
  if (tier === "失敗") effect.spawnDelay = 4;
  if (tier === "大失敗") effect.spawnDelay = 8;
  if (
    score >= 90 && event.roomType &&
    (kind === "maintenance" || kind === "supply") && bribeWorked === null
  ) {
    effect.grantEquipmentType = event.roomType;
    notes.push("做法太出色，供應商仲免費送多件裝備俾工房。");
  }

  const intentText =
    intentLabels.length > 0 ? `你嘅做法（${intentLabels.join("、")}）` : "你嘅做法";
  const narrative = `${intentText}判定為【${tier}】。${TIER_OPENING[tier]}${notes.join("")}`;

  return {
    tier,
    score,
    breakdown: {
      sincerity: Math.round(sincerity),
      investment: Math.round(investment),
      creativity: Math.round(creativity),
      attitude: Math.round(attitude),
    },
    narrative,
    queenLine: TIER_QUEEN_LINE[tier],
    effect,
    summary: eventEffectSummary(effect),
    costNotes,
    intentLabels,
    spend,
    confused: false,
  };
}

export type RoomLevel = 1 | 2 | 3;

/**
 * One original 1x1 room inside a merged room, kept so splitting
 * restores every component exactly (its own level, equipment —
 * duplicates included — price and counters), with no loss.
 * dx/dy are offsets from the merged room's top-left tile.
 */
export interface RoomComponent {
  dx: number;
  dy: number;
  level: RoomLevel;
  equipment: string[];
  price: number;
  clean: number;
  todayIncome: number;
  totalServed: number;
}

export interface Room {
  id: string;
  type: RoomType;
  /** Top-left tile of the footprint. */
  x: number;
  y: number;
  /** Footprint size in tiles; absent in pre-merge saves = 1x1.
   *  Adjacent same-type rooms auto-merge into one rectangular
   *  room (2 in line = 大房， 2x2 = 豪華大房， 3x3/4x4 = 大殿）. */
  w?: number;
  h?: number;
  /** Original 1x1 components of a merged room (absent when 1x1). */
  components?: RoomComponent[];
  /** Set on rooms produced by splitting: they sit adjacent to
   *  same-type rooms on purpose and must not instantly re-merge
   *  (or re-merge on load). Building/moving a room into their
   *  cluster clears the lock and merging resumes. */
  noAutoMerge?: boolean;
  clean: number; // 0..100
  price: number;
  equipment: string[];
  level: RoomLevel;
  todayIncome: number;
  totalServed: number;
}

export function roomW(room: Pick<Room, "w">): number {
  return Math.max(1, Math.floor(room.w ?? 1));
}
export function roomH(room: Pick<Room, "h">): number {
  return Math.max(1, Math.floor(room.h ?? 1));
}
export function roomArea(room: Pick<Room, "w" | "h">): number {
  return roomW(room) * roomH(room);
}
export function isMergedRoom(room: Pick<Room, "w" | "h">): boolean {
  return roomArea(room) > 1;
}
/** Every tile the room occupies. */
export function roomTiles(room: Pick<Room, "x" | "y" | "w" | "h">): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let dy = 0; dy < roomH(room); dy++)
    for (let dx = 0; dx < roomW(room); dx++)
      tiles.push({ x: room.x + dx, y: room.y + dy });
  return tiles;
}
export function roomContainsTile(
  room: Pick<Room, "x" | "y" | "w" | "h">,
  tx: number,
  ty: number,
): boolean {
  return tx >= room.x && tx < room.x + roomW(room) && ty >= room.y && ty < room.y + roomH(room);
}

/**
 * Illustration size tier — every tier has its own distinct room
 * illustration design per type (never the same image scaled):
 * single 1x1, wide 大房 (2-3 tiles in line), lux 豪華大房
 * (2x2 and similar), grand 大殿 (3x3/4x4 halls and long runs).
 */
export type RoomSizeTier = "single" | "wide" | "lux" | "grand";
export function roomSizeTier(room: Pick<Room, "w" | "h">): RoomSizeTier {
  const area = roomArea(room);
  if (area <= 1) return "single";
  if (area >= 7 || Math.max(roomW(room), roomH(room)) >= 4) return "grand";
  if (area >= 4) return "lux";
  return "wide";
}
export const SIZE_TIER_LABEL: Record<RoomSizeTier, string> = {
  single: "單房",
  wide: "大房",
  lux: "豪華大房",
  grand: "大殿",
};
/** e.g. "2×2 豪華大房" (empty for a plain 1x1). */
export function roomSizeLabel(room: Pick<Room, "w" | "h">): string {
  if (!isMergedRoom(room)) return "";
  return `${roomW(room)}×${roomH(room)} ${SIZE_TIER_LABEL[roomSizeTier(room)]}`;
}

/** Extra capacity from merging, on top of the component sum. */
export function mergeCapacityBonus(area: number): number {
  return area <= 1 ? 0 : Math.floor((area + 2) / 3);
}
/** Satisfaction bonus from merging (2 tiles +4, 2x2 +8, 3x3 ~+13). */
export function mergeSatBonus(area: number): number {
  return area <= 1 ? 0 : Math.round(4 * Math.log2(area));
}
/** Reference-price premium from merging (2 tiles +10%, 2x2 +20%). */
export function mergePriceMult(area: number): number {
  return area <= 1 ? 1 : 1 + Math.min(0.45, 0.1 * Math.log2(area));
}

function singleCapacity(type: RoomType, level: RoomLevel): number {
  if (type === "vip") return 1;
  return ROOM_DEFS[type].capacity + (level - 1);
}

/**
 * Capacity: a single room by level (VIP stays 1 throne); a merged
 * room sums every component's capacity plus the merge bonus, so
 * merging never loses places (merged VIP seats one per throne
 * tile plus bonus).
 */
export function roomCapacity(
  room: Pick<Room, "type" | "level" | "w" | "h" | "components">,
): number {
  const area = roomArea(room);
  if (area <= 1) return singleCapacity(room.type, room.level);
  const comps = room.components ?? [];
  const sum =
    comps.length > 0
      ? comps.reduce((s, c) => s + singleCapacity(room.type, c.level), 0)
      : singleCapacity(room.type, room.level) * area;
  return sum + mergeCapacityBonus(area);
}

/** Satisfaction bonus from room level (VIP gets a bigger bonus instead of capacity). */
export function roomLevelSatBonus(room: Pick<Room, "type" | "level">): number {
  if (room.type === "vip") return room.level === 3 ? 18 : room.level === 2 ? 10 : 0;
  return room.level === 3 ? 12 : room.level === 2 ? 6 : 0;
}

/** Total satisfaction bonus: level bonus + merge bonus. */
export function roomSatBonus(room: Room): number {
  return roomLevelSatBonus(room) + mergeSatBonus(roomArea(room));
}

/** Reference (fair) price: Lv2 +15%, Lv3 +30%, plus merge premium. */
export function roomRefPrice(room: Pick<Room, "type" | "level" | "w" | "h">): number {
  const mult = (room.level === 3 ? 1.3 : room.level === 2 ? 1.15 : 1) *
    mergePriceMult(roomArea(room));
  return Math.round((ROOM_DEFS[room.type].basePrice * mult) / 10) * 10;
}

/**
 * Cost to upgrade to the next level, or null at Lv3. Lv2 = 60%
 * build, Lv3 = 120% build, scaled by footprint area (upgrading a
 * merged room upgrades every component tile).
 */
export function roomUpgradeCost(room: Pick<Room, "type" | "level" | "w" | "h">): number | null {
  if (room.level >= 3) return null;
  const pct = room.level === 1 ? 0.6 : 1.2;
  return Math.round((ROOM_DEFS[room.type].cost * pct * roomArea(room)) / 10) * 10;
}

/** Total already spent on upgrades (for demolish refund). */
export function roomUpgradeSpent(room: Pick<Room, "type" | "level" | "w" | "h" | "components">): number {
  const spentFor = (level: RoomLevel) => {
    let total = 0;
    if (level >= 2) total += Math.round((ROOM_DEFS[room.type].cost * 0.6) / 10) * 10;
    if (level >= 3) total += Math.round((ROOM_DEFS[room.type].cost * 1.2) / 10) * 10;
    return total;
  };
  if (room.components && room.components.length > 0)
    return room.components.reduce((s, c) => s + spentFor(c.level), 0);
  return spentFor(room.level) * roomArea(room);
}

/** Demolish refund (40% of build + equipment + upgrade spend,
 *  summed over every merged component, duplicates included). */
export function roomDemolishRefund(room: Room): number {
  const def = ROOM_DEFS[room.type];
  const equipCost = (ids: string[]) =>
    def.equipment.filter((e) => ids.includes(e.id)).reduce((s, e) => s + e.cost, 0);
  let spent = def.cost * roomArea(room) + roomUpgradeSpent(room);
  if (room.components && room.components.length > 0) {
    spent += room.components.reduce((s, c) => s + equipCost(c.equipment), 0);
    // Equipment granted to the merged room as a whole (events)
    // that no component owns yet still counts.
    const owned = new Set(room.components.flatMap((c) => c.equipment));
    spent += equipCost(room.equipment.filter((id) => !owned.has(id)));
  } else {
    spent += equipCost(room.equipment);
  }
  return Math.round(spent * 0.4);
}

/** Instant-clean cost, scaled by footprint area. */
export function roomCleanCost(room: Pick<Room, "w" | "h">): number {
  return CLEAN_COST * roomArea(room);
}

/** 1..5 star rating from level, equipment, cleanliness and size. */
export function roomStars(room: Room): number {
  const score =
    room.level * 1.1 +
    room.equipment.length * 0.55 +
    (room.clean >= 85 ? 0.7 : room.clean >= 65 ? 0.35 : room.clean < 35 ? -0.6 : 0) +
    (roomArea(room) >= 4 ? 0.7 : roomArea(room) > 1 ? 0.35 : 0);
  return clamp(Math.round(score), 1, 5);
}

// ---------- room merging ----------

function componentsOf(room: Room): RoomComponent[] {
  if (room.components && room.components.length > 0) return room.components;
  return [
    {
      dx: 0, dy: 0, level: room.level, equipment: [...room.equipment],
      price: room.price, clean: room.clean,
      todayIncome: room.todayIncome, totalServed: room.totalServed,
    },
  ];
}

/** True when two same-type rooms' union is one rectangle. */
export function canMergeRooms(a: Room, b: Room): boolean {
  if (a.type !== b.type || a.id === b.id) return false;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.max(a.x + roomW(a), b.x + roomW(b)) - x;
  const h = Math.max(a.y + roomH(a), b.y + roomH(b)) - y;
  // No overlap (rooms never overlap) + bounding box exactly filled
  // means the union is a rectangle and the rooms touch.
  return w * h === roomArea(a) + roomArea(b);
}

/**
 * Merge two same-type rooms whose union is a rectangle. Level =
 * highest component level (no loss), equipment = union (each item
 * once in the room list; duplicates stay recorded per component
 * for splitting), cleanliness = area-weighted average, price =
 * the higher component price, counters summed. The larger room's
 * id survives so guests already inside keep their room.
 */
export function mergeTwoRooms(a: Room, b: Room): Room {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.max(a.x + roomW(a), b.x + roomW(b)) - x;
  const h = Math.max(a.y + roomH(a), b.y + roomH(b)) - y;
  const comps: RoomComponent[] = [];
  for (const room of [a, b]) {
    for (const c of componentsOf(room)) {
      comps.push({
        ...c,
        dx: room.x - x + c.dx,
        dy: room.y - y + c.dy,
        equipment: [...c.equipment],
      });
    }
  }
  comps.sort((p, q) => p.dy - q.dy || p.dx - q.dx);
  const areaA = roomArea(a);
  const areaB = roomArea(b);
  return {
    id: areaA >= areaB ? a.id : b.id,
    type: a.type,
    x, y, w, h,
    components: comps,
    clean: (a.clean * areaA + b.clean * areaB) / (areaA + areaB),
    price: Math.max(a.price, b.price),
    equipment: [...new Set([...a.equipment, ...b.equipment])],
    level: Math.max(a.level, b.level) as RoomLevel,
    todayIncome: a.todayIncome + b.todayIncome,
    totalServed: a.totalServed + b.totalServed,
  };
}

export interface MergeResult {
  rooms: Room[];
  /** One entry per merge that happened, for log/notice text. */
  merges: { type: RoomType; w: number; h: number }[];
  /** Old room id -> surviving room id, to remap guests. */
  idMap: Map<string, string>;
}

/**
 * Auto-merge every mergeable same-type pair, largest first, until
 * none remain: 2 in line become a 大房， four in a square become
 * 2x2, and bigger rectangles/squares (3x3, 4x4) form the same
 * way. A non-rectangular cluster merges its largest rectangular
 * subset and leaves the rest beside it — no tile is ever counted
 * twice. Rooms flagged noAutoMerge (fresh from a split) are left
 * alone unless their id is in `forceIds` (the cluster a build or
 * move just touched).
 */
export function normalizeMergedRooms(
  input: Room[],
  forceIds?: Set<string>,
): MergeResult {
  let rooms = input.map((r) => ({ ...r }));
  const merges: MergeResult["merges"] = [];
  const idMap = new Map<string, string>();
  for (;;) {
    let best: { i: number; j: number; area: number; squareness: number } | null = null;
    for (let i = 0; i < rooms.length; i++) {
      for (let j = i + 1; j < rooms.length; j++) {
        const a = rooms[i];
        const b = rooms[j];
        if (!a || !b || !canMergeRooms(a, b)) continue;
        const locked =
          (a.noAutoMerge && !forceIds?.has(a.id)) ||
          (b.noAutoMerge && !forceIds?.has(b.id));
        if (locked) continue;
        const area = roomArea(a) + roomArea(b);
        const w = Math.max(a.x + roomW(a), b.x + roomW(b)) - Math.min(a.x, b.x);
        const h = Math.max(a.y + roomH(a), b.y + roomH(b)) - Math.min(a.y, b.y);
        const squareness = -Math.abs(w - h);
        if (
          !best ||
          area > best.area ||
          (area === best.area && squareness > best.squareness)
        ) {
          best = { i, j, area, squareness };
        }
      }
    }
    if (!best) break;
    const a = rooms[best.i] as Room;
    const b = rooms[best.j] as Room;
    const merged = mergeTwoRooms(a, b);
    merges.push({ type: merged.type, w: roomW(merged), h: roomH(merged) });
    for (const old of [a.id, b.id]) {
      if (old !== merged.id) idMap.set(old, merged.id);
    }
    // Anything already remapped onto a swallowed id follows along.
    for (const [from, to] of idMap) {
      if (to === a.id || to === b.id) idMap.set(from, merged.id);
    }
    rooms = rooms.filter((_, idx) => idx !== best.i && idx !== best.j);
    rooms.push(merged);
  }
  return { rooms, merges, idMap };
}

/**
 * Ids of the same-type connected cluster containing `roomId`
 * (orthogonal adjacency, footprint-aware). Building or moving a
 * room forces merging inside its cluster, clearing split locks.
 */
export function sameTypeClusterIds(rooms: Room[], roomId: string): Set<string> {
  const start = rooms.find((r) => r.id === roomId);
  const ids = new Set<string>();
  if (!start) return ids;
  const queue = [start];
  ids.add(start.id);
  while (queue.length > 0) {
    const cur = queue.pop() as Room;
    for (const other of rooms) {
      if (ids.has(other.id) || other.type !== cur.type) continue;
      const touching = roomTiles(other).some((t) =>
        roomTiles(cur).some(
          (c) => Math.abs(c.x - t.x) + Math.abs(c.y - t.y) === 1,
        ),
      );
      if (touching) {
        ids.add(other.id);
        queue.push(other);
      }
    }
  }
  return ids;
}

/**
 * Split a merged room back into its original 1x1 rooms in place:
 * each component keeps its level/equipment/price; cleanliness is
 * the merged room's current value for all; income/served counters
 * are shared out evenly; equipment granted to the merged room as
 * a whole goes to the first component. Split rooms are flagged
 * noAutoMerge so they stay split until the player builds or moves
 * a room into the cluster. The first component keeps the merged
 * room's id.
 */
export function splitMergedRoom(room: Room): Room[] {
  const comps = componentsOf(room);
  const maxCompPrice = Math.max(...comps.map((c) => c.price));
  const maxCompLevel = Math.max(...comps.map((c) => c.level));
  const owned = new Set(comps.flatMap((c) => c.equipment));
  const extraEquip = room.equipment.filter((id) => !owned.has(id));
  const share = (total: number, i: number) =>
    Math.floor(total / comps.length) + (i < total % comps.length ? 1 : 0);
  return comps.map((c, i) => ({
    id: i === 0 ? room.id : newId("room"),
    type: room.type,
    x: room.x + c.dx,
    y: room.y + c.dy,
    w: 1,
    h: 1,
    noAutoMerge: true,
    clean: room.clean,
    // A price/level change made while merged applies to all.
    price: room.price !== maxCompPrice ? room.price : c.price,
    equipment: i === 0 ? [...c.equipment, ...extraEquip] : [...c.equipment],
    level: (room.level > maxCompLevel ? room.level : c.level) as RoomLevel,
    todayIncome: share(room.todayIncome, i),
    totalServed: share(room.totalServed, i),
  }));
}

/** Display stars for an equipment tier (index 0..2). */
export function equipStars(index: number): number {
  return clamp(index + 2, 1, 5);
}

export interface DayStats {
  income: number;
  fines: number;
  served: number;
  lost: number;
  repStart: number;
  /** Net money from random-event choices today (shown in the ledger). */
  eventNet: number;
}

export interface HistoryDay {
  day: number;
  income: number;
  wages: number;
  fines: number;
  served: number;
  lost: number;
  repChange: number;
  /** Random-event net money that day; absent in pre-event saves. */
  eventNet?: number;
  net: number;
}

export interface Inspection {
  day: number;
  line: string;
  amount: number;
  repDelta: number;
  title: string;
}

export interface GameState {
  version: 1;
  money: number;
  day: number;
  progress: number; // 0..1 of the day
  phase: "open" | "ledger";
  reputation: number; // 0..100
  attention: number; // 0..100 鄰里注意
  landLevel: number; // 0..2
  rooms: Room[];
  staff: { cleaner: boolean; receptionist: boolean };
  history: HistoryDay[];
  dayStats: DayStats;
  totalServed: number;
  totalLost: number;
  totalBuilt: number;
  inspection: Inspection | null;
  fineCooldownDay: number; // last day a fine was issued
  /** Random event waiting for the player's choice (pauses time). */
  pendingEventId: string | null;
  /** Last event shown, so the same one never repeats consecutively. */
  lastEventId: string | null;
  /** Random events already triggered today / today's quota (1-2). */
  eventsToday: number;
  eventQuotaToday: number;
  /** Day progress (0..1) at which the next event triggers; >1 = none. */
  nextEventAt: number;
  /** Recent free-text event responses (normalised), for repeat-use
   *  diminishing returns in the judgement engine. */
  customEventHistory: string[];
}

export const GRID_W = 7;
export const GRID_H = 6;
export const DAY_SECONDS = 100;
export const EXPAND_COSTS = [6000, 12000];
export const WAGES = { cleaner: 350, receptionist: 450 };
export const CLEAN_COST = 80;

/**
 * Fixed reception room （接待房）: two tiles against the left wall
 * (x = 0) at the front of the map, with the entrance door in that
 * left wall. It is a permanent facility — not in the build menu,
 * cannot be demolished or moved, and build/move modes treat its
 * tiles as occupied. Land expansion never moves it: it stays glued
 * to the left wall and the entrance.
 */
export const RECEPTION_TILES: { x: number; y: number }[] = [
  { x: 0, y: 4 },
  { x: 0, y: 5 },
];

export function isReceptionTile(x: number, y: number): boolean {
  return RECEPTION_TILES.some((t) => t.x === x && t.y === y);
}

/** True when a raw save JSON has a built room on the reception footprint. */
export function saveHasReceptionConflict(json: string): boolean {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    return (
      Array.isArray(raw.rooms) &&
      raw.rooms.some(
        (r) =>
          r &&
          roomTiles({ x: r.x, y: r.y, w: r.w ?? 1, h: r.h ?? 1 }).some((t) =>
            isReceptionTile(t.x, t.y),
          ),
      )
    );
  } catch {
    return false;
  }
}

/**
 * Merges parseGame will perform on load (adjacent same-type rooms
 * in a pre-merge save), so the UI can log them. Null when the save
 * has no mergeable neighbours (split-locked rooms never count).
 */
export function saveMergeSummary(
  json: string,
): { count: number; labels: string[] } | null {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    if (!Array.isArray(raw.rooms)) return null;
    const rooms = raw.rooms
      .filter(
        (r): r is Room =>
          !!r &&
          typeof r.id === "string" &&
          ROOM_TYPES.includes(r.type) &&
          Number.isFinite(r.x) &&
          Number.isFinite(r.y),
      )
      .map((r) => sanitizeRoom(r));
    const { merges } = normalizeMergedRooms(rooms);
    if (merges.length === 0) return null;
    return {
      count: merges.length,
      labels: merges.map(
        (m) =>
          `${ROOM_DEFS[m.type].name}合併成 ${m.w}×${m.h} ${SIZE_TIER_LABEL[roomSizeTier(m)]}`,
      ),
    };
  } catch {
    return null;
  }
}

/** Normalise one loaded room: defaults for pre-level/pre-merge saves. */
function sanitizeRoom(r: Room): Room {
  const w = clamp(Math.floor(r.w ?? 1) || 1, 1, GRID_W);
  const h = clamp(Math.floor(r.h ?? 1) || 1, 1, GRID_H);
  const validEquip = (ids: unknown): string[] =>
    Array.isArray(ids)
      ? ids.filter(
          (id): id is string =>
            typeof id === "string" &&
            ROOM_DEFS[r.type].equipment.some((e) => e.id === id),
        )
      : [];
  let components: RoomComponent[] | undefined;
  if (w * h > 1 && Array.isArray(r.components)) {
    const seen = new Set<string>();
    components = r.components
      .filter(
        (c) =>
          c &&
          Number.isFinite(c.dx) &&
          Number.isFinite(c.dy) &&
          c.dx >= 0 && c.dx < w &&
          c.dy >= 0 && c.dy < h &&
          !seen.has(`${c.dx},${c.dy}`) &&
          (seen.add(`${c.dx},${c.dy}`), true),
      )
      .map((c) => ({
        dx: Math.floor(c.dx),
        dy: Math.floor(c.dy),
        level: clamp(Math.floor(c.level ?? 1), 1, 3) as RoomLevel,
        equipment: validEquip(c.equipment),
        price: Math.max(50, Number.isFinite(c.price) ? c.price : ROOM_DEFS[r.type].basePrice),
        clean: clamp(c.clean ?? 80, 0, 100),
        todayIncome: Math.max(0, Number.isFinite(c.todayIncome) ? c.todayIncome : 0),
        totalServed: Math.max(0, Math.floor(Number.isFinite(c.totalServed) ? c.totalServed : 0)),
      }));
    // A merged room must account for every footprint tile; if the
    // component list is incomplete, rebuild it from the room level.
    if (components.length !== w * h) {
      components = [];
      for (let dy = 0; dy < h; dy++)
        for (let dx = 0; dx < w; dx++)
          components.push({
            dx, dy,
            level: clamp(Math.floor(r.level ?? 1), 1, 3) as RoomLevel,
            equipment: dx === 0 && dy === 0 ? validEquip(r.equipment) : [],
            price: Math.max(50, r.price ?? ROOM_DEFS[r.type].basePrice),
            clean: clamp(r.clean ?? 80, 0, 100),
            todayIncome: 0,
            totalServed: 0,
          });
    }
  }
  return {
    id: r.id,
    type: r.type,
    x: clamp(Math.floor(r.x), 0, GRID_W - w),
    y: clamp(Math.floor(r.y), 0, GRID_H - h),
    w,
    h,
    components,
    noAutoMerge: r.noAutoMerge === true ? true : undefined,
    clean: clamp(r.clean ?? 80, 0, 100),
    price: Math.max(50, r.price ?? ROOM_DEFS[r.type].basePrice),
    equipment: validEquip(r.equipment),
    level: clamp(Math.floor(r.level ?? 1), 1, 3) as RoomLevel,
    todayIncome: Math.max(0, Number.isFinite(r.todayIncome) ? r.todayIncome : 0),
    totalServed: Math.max(0, Math.floor(Number.isFinite(r.totalServed) ? r.totalServed : 0)),
  };
}

/**
 * Room types permanently deleted 2026-12-17 (not on the player's
 * redrawn character sheet). Kept only as a refund table so a built
 * room of one of these types in an old save can be removed on load
 * with its full spend returned: build cost + upgrade spend
 * (Lv2 = 60% of build, Lv3 = +120%, same as roomUpgradeSpent) +
 * installed equipment cost. Nothing else in the game references
 * these types; guests never request them.
 */
const LEGACY_DELETED_ROOMS: Record<
  string,
  { name: string; cost: number; equipment: Record<string, number> }
> = {
  kigu: {
    name: "Kigurumi/人偶房", cost: 2200,
    equipment: { "kigu-shelf": 450, "doll-dress": 750, vanity: 1100 },
  },
  balloon: {
    name: "氣球房", cost: 1600,
    equipment: { "balloon-arch": 300, "inflatable-sofa": 500, "balloon-wall": 800 },
  },
  fursuit: {
    name: "獸裝房", cost: 2400,
    equipment: { "fursuit-head": 500, "fursuit-rack": 800, "paw-cushion": 1200 },
  },
  ballet: {
    name: "芭蕾房", cost: 2100,
    equipment: { barre: 450, "pointe-shoes": 700, "grand-piano": 1050 },
  },
  mirror: {
    name: "鏡房", cost: 2700,
    equipment: { "mirror-wall": 600, "infinity-mirror": 950, chandelier: 1450 },
  },
};

export interface DeletedRoomRefund {
  count: number;
  refund: number;
  names: string[];
}

function deletedRoomRefundForRooms(rooms: unknown[]): DeletedRoomRefund {
  let count = 0;
  let refund = 0;
  const names: string[] = [];
  for (const r of rooms) {
    if (!r || typeof r !== "object") continue;
    const room = r as { type?: unknown; level?: unknown; equipment?: unknown };
    if (typeof room.type !== "string") continue;
    const legacy = LEGACY_DELETED_ROOMS[room.type];
    if (!legacy) continue;
    count += 1;
    names.push(legacy.name);
    refund += legacy.cost;
    const level = clamp(Math.floor(Number(room.level ?? 1)) || 1, 1, 3);
    if (level >= 2) refund += Math.round((legacy.cost * 0.6) / 10) * 10;
    if (level >= 3) refund += Math.round((legacy.cost * 1.2) / 10) * 10;
    if (Array.isArray(room.equipment)) {
      for (const id of room.equipment) {
        if (typeof id === "string") refund += legacy.equipment[id] ?? 0;
      }
    }
  }
  return { count, refund, names };
}

/**
 * Deleted-type rooms in a raw save JSON and the refund parseGame
 * will add back on load, so the UI can log the removal. Null when
 * the save has none.
 */
export function saveDeletedRoomRefund(json: string): DeletedRoomRefund | null {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    if (!Array.isArray(raw.rooms)) return null;
    const result = deletedRoomRefundForRooms(raw.rooms);
    return result.count > 0 ? result : null;
  } catch {
    return null;
  }
}

export function isUnlocked(x: number, y: number, landLevel: number): boolean {
  if (landLevel >= 2) return x >= 0 && x < GRID_W && y >= 0 && y < GRID_H;
  if (landLevel === 1) return x >= 0 && x < GRID_W && y >= 0 && y <= 3;
  return x >= 1 && x <= 5 && y >= 0 && y <= 3;
}

let idCounter = 0;
export function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function initialGame(): GameState {
  return {
    version: 1,
    money: 9500,
    day: 1,
    progress: 0,
    phase: "open",
    reputation: 42,
    attention: 10,
    landLevel: 0,
    rooms: [
      {
        id: "room-starter",
        type: "stocking",
        x: 2,
        y: 1,
        clean: 92,
        price: ROOM_DEFS.stocking.basePrice,
        equipment: [],
        level: 1,
        todayIncome: 0,
        totalServed: 0,
      },
    ],
    staff: { cleaner: false, receptionist: false },
    history: [],
    dayStats: { income: 0, fines: 0, served: 0, lost: 0, repStart: 42, eventNet: 0 },
    totalServed: 0,
    totalLost: 0,
    totalBuilt: 1,
    pendingEventId: null,
    lastEventId: null,
    customEventHistory: [],
    eventsToday: 0,
    eventQuotaToday: scheduleEventDay().quota,
    nextEventAt: scheduleEventDay().nextAt,
    inspection: {
      day: 1,
      title: "女王開店訓話",
      line: "哼，nico，呢間工房就交俾你打理。黑絲房主人已經起好一間俾你，唔好令主人失望——起多間房、招呼好客人，聲望升到 60，聽到未？",
      amount: 0,
      repDelta: 0,
    },
    fineCooldownDay: 0,
  };
}

/** Loose validation/merge for a loaded save; returns null if unusable. */
export function parseGame(json: string): GameState | null {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.rooms)) return null;
    const base = initialGame();
    // Deleted room types (kigu/balloon/fursuit/ballet/mirror): a
    // built room of one of these in an old save is removed and its
    // build + upgrade + equipment spend refunded into money below;
    // every other room and all progress is preserved.
    const deletedRefund = deletedRoomRefundForRooms(raw.rooms);
    const rooms = raw.rooms
      .filter(
        (r): r is Room =>
          !!r &&
          typeof r.id === "string" &&
          ROOM_TYPES.includes(r.type) &&
          Number.isFinite(r.x) &&
          Number.isFinite(r.y),
      )
      .map((r) => sanitizeRoom(r));
    // Reception-room footprint: a room built there in an older save is
    // relocated (whole footprint) to the nearest spot that fits
    // (unlocked tiles first), preserving everything — never deleted.
    const landLevel = clamp(Math.floor(raw.landLevel ?? 0), 0, 2);
    const onReception = (r: Room) =>
      roomTiles(r).some((t) => isReceptionTile(t.x, t.y));
    const occupied = new Set<string>();
    for (const r of rooms) {
      if (onReception(r)) continue;
      for (const t of roomTiles(r)) occupied.add(`${t.x},${t.y}`);
    }
    for (const r of rooms) {
      if (!onReception(r)) continue;
      let best: { x: number; y: number; score: number } | null = null;
      for (let ty = 0; ty + roomH(r) <= GRID_H; ty++) {
        for (let tx = 0; tx + roomW(r) <= GRID_W; tx++) {
          const tiles = roomTiles({ x: tx, y: ty, w: roomW(r), h: roomH(r) });
          if (tiles.some((t) => isReceptionTile(t.x, t.y) || occupied.has(`${t.x},${t.y}`)))
            continue;
          const score =
            Math.abs(tx - r.x) + Math.abs(ty - r.y) +
            (tiles.every((t) => isUnlocked(t.x, t.y, landLevel)) ? 0 : 100);
          if (!best || score < best.score) best = { x: tx, y: ty, score };
        }
      }
      if (best) {
        r.x = best.x;
        r.y = best.y;
        for (const t of roomTiles(r)) occupied.add(`${t.x},${t.y}`);
      }
    }
    // Adjacent same-type rooms in a pre-merge save merge on load
    // (split-locked rooms stay split); nothing is lost in a merge.
    const mergedRooms = normalizeMergedRooms(rooms).rooms;
    return {
      ...base,
      ...raw,
      version: 1,
      rooms: mergedRooms,
      staff: {
        cleaner: !!raw.staff?.cleaner,
        receptionist: !!raw.staff?.receptionist,
      },
      history: Array.isArray(raw.history) ? raw.history : [],
      dayStats: { ...base.dayStats, ...(raw.dayStats ?? {}) },
      money:
        (Number.isFinite(raw.money) ? (raw.money as number) : base.money) +
        deletedRefund.refund,
      day: Math.max(1, Math.floor(raw.day ?? 1)),
      progress: clamp(raw.progress ?? 0, 0, 1),
      reputation: clamp(raw.reputation ?? 42, 0, 100),
      attention: clamp(raw.attention ?? 10, 0, 100),
      landLevel: clamp(Math.floor(raw.landLevel ?? 0), 0, 2),
      phase: raw.phase === "ledger" ? "ledger" : "open",
      inspection: raw.inspection ?? null,
      // Random-event fields: old saves predate them, so default to a
      // fresh schedule for the rest of today (none if day nearly over).
      pendingEventId:
        typeof raw.pendingEventId === "string" && EVENT_IDS.has(raw.pendingEventId)
          ? raw.pendingEventId
          : null,
      lastEventId:
        typeof raw.lastEventId === "string" && EVENT_IDS.has(raw.lastEventId)
          ? raw.lastEventId
          : null,
      customEventHistory: Array.isArray(raw.customEventHistory)
        ? raw.customEventHistory
            .filter((t): t is string => typeof t === "string")
            .slice(-12)
        : [],
      eventsToday: clamp(Math.floor(raw.eventsToday ?? 0), 0, 2),
      eventQuotaToday: clamp(Math.floor(raw.eventQuotaToday ?? 1), 0, 2),
      nextEventAt:
        Number.isFinite(raw.nextEventAt) && (raw.nextEventAt as number) > 0
          ? clamp(raw.nextEventAt as number, 0, 2)
          : clamp(raw.progress ?? 0, 0, 1) < 0.8
            ? Math.max(clamp(raw.progress ?? 0, 0, 1) + 0.12, 0.3)
            : 2,
    };
  } catch {
    return null;
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export const CUSTOMER_NAMES = [
  "阿凛", "小葵", "阿澪", "千夏", "阿櫻", "小雪", "阿薰", "美羽",
  "阿澪子", "小雛", "阿蘭", "結衣", "阿楓", "小桃", "阿菖蒲", "莉子",
];

export function attentionLabel(v: number): string {
  if (v < 30) return "低調";
  if (v < 55) return "留意";
  if (v < 75) return "高調";
  return "危險";
}

export function timeLabel(progress: number): string {
  const mins = 9 * 60 + progress * 13 * 60;
  const h = Math.floor(mins / 60);
  const m = Math.floor(mins % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
