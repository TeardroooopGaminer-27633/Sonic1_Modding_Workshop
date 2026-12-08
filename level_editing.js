// level_editing.js — ROM-backed level grid & object editing for the Sonic 1 Modding Workshop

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
    throw new Error("Load a ROM first using rom_put.js before editing the level.");
  }
  if (!state.level || !(state.level.tiles instanceof Uint8Array)) {
    state.level = createLevelData(64, 16, DEFAULT_ROM_LEVEL_OFFSET);
  }
}

/**
 * Loads a grid of raw bytes directly from state.romBytes starting at startOffset.
 */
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

  const safeOffset = Math.max(0, Math.min(Number(startOffset) || 0, Math.max(0, state.romBytes.length - 1)));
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

/**
 * Reads the current byte at (col, row) directly from state.romBytes when available.
 */
export function getLevelTile(state, col, row) {
  if (!state.romLoaded || !state.romBytes || !state.level) return 0;
  const { width, height, romOffset = DEFAULT_ROM_LEVEL_OFFSET, tiles } = state.level;
  if (col < 0 || col >= width || row < 0 || row >= height) return 0;

  const idx = row * width + col;
  const romAddr = romOffset + idx;
  if (romAddr >= 0 && romAddr < state.romBytes.length) {
    return state.romBytes[romAddr];
  }
  return tiles?.[idx] ?? 0;
}

/**
 * Writes a byte value (0x00 - 0xFF) to both state.level.tiles and state.romBytes.
 */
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

export function fillLevelRow(state, row, byteValue, startCol = 0, endCol = null) {
  ensureRomForLevelEdit(state);
  const { width, height, tiles, romOffset = DEFAULT_ROM_LEVEL_OFFSET } = state.level;
  if (row < 0 || row >= height) return;

  const from = Math.max(0, startCol);
  const to = endCol === null ? width - 1 : Math.min(width - 1, endCol);
  const cleanByte = Number(byteValue) & 0xFF;

  for (let c = from; c <= to; c++) {
    const idx = row * width + c;
    tiles[idx] = cleanByte;
    const romAddr = romOffset + idx;
    if (romAddr >= 0 && romAddr < state.romBytes.length) {
      state.romBytes[romAddr] = cleanByte;
    }
  }

  state.dirty = true;
}

/**
 * Resets the grid view to 0x00 and zeroes that byte range inside state.romBytes.
 */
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

export function removeLevelObject(state, entityId) {
  ensureRomForLevelEdit(state);
  const before = state.entities.length;
  state.entities = state.entities.filter((e) => e.id !== entityId);
  if (state.entities.length !== before) {
    state.dirty = true;
    return true;
  }
  return false;
}

export function exportLevelJson(state) {
  ensureRomForLevelEdit(state);
  return JSON.stringify(
    {
      fileName: state.romFileName,
      romOffset: state.level.romOffset,
      width: state.level.width,
      height: state.level.height,
      tileSize: state.level.tileSize,
      tiles: Array.from(state.level.tiles),
      entities: state.entities
    },
    null,
    2
  );
}

export function importLevelJson(state, jsonText, onLog) {
  ensureRomForLevelEdit(state);
  const parsed = JSON.parse(jsonText);
  const width = Number(parsed.width) || 64;
  const height = Number(parsed.height) || 16;
  const romOffset =
    parsed.romOffset !== undefined
      ? Number(parsed.romOffset) >>> 0
      : state.level.romOffset ?? DEFAULT_ROM_LEVEL_OFFSET;

  const nextTiles = new Uint8Array(width * height);
  if (Array.isArray(parsed.tiles)) {
    for (let i = 0; i < Math.min(nextTiles.length, parsed.tiles.length); i++) {
      const cleanByte = Number(parsed.tiles[i]) & 0xFF;
      nextTiles[i] = cleanByte;
      const romAddr = romOffset + i;
      if (romAddr >= 0 && romAddr < state.romBytes.length) {
        state.romBytes[romAddr] = cleanByte;
      }
    }
  }

  state.level = {
    width,
    height,
    tileSize: Number(parsed.tileSize) || 16,
    romOffset,
    tiles: nextTiles
  };
  state.entities = Array.isArray(parsed.entities) ? parsed.entities : [];
  state.dirty = true;
  onLog?.(
    `Imported level layout (${width}x${height} at 0x${romOffset.toString(16).toUpperCase()}, ${state.entities.length} objects).`
  );
}
