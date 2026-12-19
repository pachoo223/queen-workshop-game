// Standalone save storage for the GitHub / static-host build.
// Autosave and the three manual slots live in this browser's localStorage.

export type SaveSlot = "auto" | "manual" | "slot1" | "slot2" | "slot3";

export interface SaveEntry {
  stateJson: string;
  updatedAt: string;
}

export interface Saves {
  auto: SaveEntry | null;
  manual: SaveEntry | null;
  slot1: SaveEntry | null;
  slot2: SaveEntry | null;
  slot3: SaveEntry | null;
}

const PREFIX = "queen-workshop-save:";

function read(slot: SaveSlot): SaveEntry | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + slot);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      "stateJson" in parsed &&
      "updatedAt" in parsed &&
      typeof parsed.stateJson === "string" &&
      typeof parsed.updatedAt === "string"
    ) {
      return { stateJson: parsed.stateJson, updatedAt: parsed.updatedAt };
    }
    return null;
  } catch {
    return null;
  }
}

export const api = {
  async getSaves(_args: Record<string, never>): Promise<Saves> {
    return {
      auto: read("auto"),
      manual: read("manual"),
      slot1: read("slot1"),
      slot2: read("slot2"),
      slot3: read("slot3"),
    };
  },
  async saveGame(args: { slot: SaveSlot; stateJson: string }) {
    const updatedAt = new Date().toISOString();
    window.localStorage.setItem(
      PREFIX + args.slot,
      JSON.stringify({ stateJson: args.stateJson, updatedAt }),
    );
    return { ok: true, updatedAt };
  },
  async clearSave(args: { slot: SaveSlot }) {
    window.localStorage.removeItem(PREFIX + args.slot);
    return { ok: true };
  },
};
