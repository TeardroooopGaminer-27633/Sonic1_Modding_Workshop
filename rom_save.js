// rom_put.js — ROM file loading, header parsing, and CRC32 for Sonic 1 Modding Workshop

export function computeCrc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xEDB88320 & mask);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function readAscii(bytes, start, length) {
  let out = "";
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) {
    const ch = bytes[i];
    out += ch >= 32 && ch <= 126 ? String.fromCharCode(ch) : " ";
  }
  return out.trimEnd();
}

export function parseGenesisHeader(bytes) {
  if (!bytes || bytes.length < 0x200) {
    return {
      overseasTitle: "(ROM too short for header)",
      domesticTitle: "(ROM too short for header)",
      serialNumber: "(none)",
      headerChecksum: 0
    };
  }

  return {
    overseasTitle: readAscii(bytes, 0x0150, 48),
    domesticTitle: readAscii(bytes, 0x0120, 48),
    serialNumber: readAscii(bytes, 0x0180, 14),
    headerChecksum: ((bytes[0x018E] << 8) | bytes[0x018F]) >>> 0
  };
}

export async function putRomFromFile(file, state, onLog) {
  if (!file) {
    throw new Error("No ROM file selected.");
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) {
    throw new Error("Selected ROM file is empty.");
  }

  state.romLoaded = true;
  state.romFileName = file.name;
  state.romBytes = bytes;
  state.romHeader = parseGenesisHeader(bytes);
  state.romCrc32 = computeCrc32(bytes);
  state.entities = [];
  state.dirty = false;

  onLog?.(
    `Loaded ROM "${file.name}" (${bytes.length.toLocaleString()} bytes, CRC32: 0x${state.romCrc32
      .toString(16)
      .toUpperCase()
      .padStart(8, "0")}).`
  );
  return state;
}

export function clearRomFromApp(state, onLog) {
  state.romLoaded = false;
  state.romFileName = null;
  state.romBytes = null;
  state.romHeader = null;
  state.romCrc32 = null;
  state.entities = [];
  state.dirty = false;
  state.level = {
    width: 64,
    height: 16,
    tileSize: 16,
    romOffset: 0x0200,
    tiles: new Uint8Array(64 * 16)
  };
  onLog?.("Unloaded ROM. Stage reset to empty.");
}
