// level_editing.js — Level grid & object editing for the Sonic 1 Modding Workshop

export function createLevelData(width = 64, height = 16, fillTile = 0) {
  const tiles = new Uint16Array(width * height);
  if (fillTile !== 0) {
    tiles.fill(fillTile);
  }
  return {
    width,
    height,
    tileSize: 16,
    tiles
  };
}

export function ensureRomForLevelEdit(state) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("Load a ROM first using rom_put.js before editing the level.");
  }
  if (!state.level || !state.level.tiles) {
    state.level = createLevelData(64, 16, 0);
  }
}

export function setLevelTile(state, col, row, tileId) {
  ensureRomForLevelEdit(state);
  const { width, height, tiles } = state.level;
  if (col < 0 || col >= width || row < 0 || row >= height) {
    return false;
  }
  tiles[row * width + col] = Number(tileId) >>> 0;
  state.dirty = true;
  return true;
}

export function getLevelTile(state, col, row) {
  if (!state.romLoaded || !state.level?.tiles) return 0;
  const { width, height, tiles } = state.level;
  if (col < 0 || col >= width || row < 0 || row >= height) return 0;
  return tiles[row * width + col];
}

export function fillLevelRow(state, row, tileId, startCol = 0, endCol = null) {
  ensureRomForLevelEdit(state);
  const { width, height, tiles } = state.level;
  if (row < 0 || row >= height) return;

  const from = Math.max(0, startCol);
  const to = endCol === null ? width - 1 : Math.min(width - 1, endCol);

  for (let c = from; c <= to; c++) {
    tiles[row * width + c] = Number(tileId) >>> 0;
  }
  state.dirty = true;
}

export function clearLevelTiles(state) {
  ensureRomForLevelEdit(state);
  state.level.tiles.fill(0);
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
  return JSON.stringify(
    {
      fileName: state.romFileName,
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
  const nextTiles = new Uint16Array(width * height);

  if (Array.isArray(parsed.tiles)) {
    for (let i = 0; i < Math.min(nextTiles.length, parsed.tiles.length); i++) {
      nextTiles[i] = Number(parsed.tiles[i]) >>> 0;
    }
  }

  state.level.width = width;
  state.level.height = height;
  state.level.tileSize = Number(parsed.tileSize) || 16;
  state.level.tiles = nextTiles;
  state.entities = Array.isArray(parsed.entities) ? parsed.entities : [];
  state.dirty = true;
  onLog?.(`Imported level layout (${width}x${height}, ${state.entities.length} objects).`);
}
