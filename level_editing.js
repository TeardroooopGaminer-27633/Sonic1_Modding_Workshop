// level_editing.js — ROM-backed level grid & object editing

export const DEFAULT_ROM_LEVEL_OFFSET = 0x0200;

export function createLevelData(width = 64, height = 16, startOffset = DEFAULT_ROM_LEVEL_OFFSET) {
  return {
    width,
    height,
    tileSize: 16,
    romOffset: startOffset,
    tiles: new Uint8Array(width * height)
  };
}

export function ensureRomForLevelEdit(state) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("Load a ROM first before editing.");
  }
  if (!state.level || !(state.level.tiles instanceof Uint8Array)) {
    state.level = createLevelData(64, 16, DEFAULT_ROM_LEVEL_OFFSET);
  }
}

export function loadLevelFromRomBytes(
  state,
  startOffset = DEFAULT_ROM_LEVEL_OFFSET,
  width = 64,
  height = 16,
  onLog
) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("No ROM loaded.");
  }

  const safeOffset = Math.max(
    0,
    Math.min(Number(startOffset) || 0, Math.max(0, state.romBytes.length - 1))
  );
  const count = width * height;
  const tiles = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const romIdx = safeOffset + i;
    tiles[i] = romIdx < state.romBytes.length ? state.romBytes[romIdx] : 0;
  }

  state.level = {
    width,
    height,
    tileSize: 16,
    romOffset: safeOffset,
    tiles
  };

  onLog?.(
    `Loaded ${width}x${height} ROM byte grid from offset 0x${safeOffset.toString(16).toUpperCase()}.`
  );
  return state.level;
}

export function setLevelTile(state, col, row, byteValue) {
  ensureRomForLevelEdit(state);
  const { width, height, tiles, romOffset = DEFAULT_ROM_LEVEL_OFFSET } = state.level;
  if (col < 0 || col >= width || row < 0 || row >= height) {
    return false;
  }

  const idx = row * width + col;
  const cleanByte = Number(byteValue) & 0xFF;
  tiles[idx] = cleanByte;

  const romAddr = romOffset + idx;
  if (romAddr >= 0 && romAddr < state.romBytes.length) {
    state.romBytes[romAddr] = cleanByte;
  }

  state.dirty = true;
  return true;
}

export function clearLevelTiles(state) {
  ensureRomForLevelEdit(state);
  const { tiles, romOffset = DEFAULT_ROM_LEVEL_OFFSET } = state.level;
  tiles.fill(0);

  for (let i = 0; i < tiles.length; i++) {
    const romAddr = romOffset + i;
    if (romAddr >= 0 && romAddr < state.romBytes.length) {
      state.romBytes[romAddr] = 0;
    }
  }

  state.dirty = true;
}

export function addLevelObject(state, obj) {
  ensureRomForLevelEdit(state);
  const entity = {
    id: obj.id ?? `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: obj.type ?? "ring",
    x: Number(obj.x) || 0,
    y: Number(obj.y) || 0
  };
  state.entities.push(entity);
  state.dirty = true;
  return entity;
}
