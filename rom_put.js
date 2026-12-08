// rom_put.js — Put / load a Sega Genesis ROM (.bin / .md) into the workshop app

export const ROM_CONSTANTS = {
  MAX_SIZE_BYTES: 16 * 1024 * 1024, // 16 MB safety cap
  HEADER_START: 0x0100,
  HEADER_END: 0x01FF,
  CHECKSUM_OFFSET: 0x018E,
  CHECKSUM_START: 0x0200,
  ACCEPTED_EXTENSIONS: [".bin", ".md", ".gen", ".smd"]
};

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

export function readAsciiField(bytes, start, length) {
  let out = "";
  const limit = Math.min(bytes.length, start + length);
  for (let i = start; i < limit; i++) {
    const code = bytes[i];
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out.trim();
}

export function readUint16BE(bytes, offset) {
  if (offset + 1 >= bytes.length) return 0;
  return ((bytes[offset] << 8) | bytes[offset + 1]) >>> 0;
}

export function readUint32BE(bytes, offset) {
  if (offset + 3 >= bytes.length) return 0;
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>> 0
  );
}

export function parseGenesisHeader(bytes) {
  return {
    consoleName: readAsciiField(bytes, 0x0100, 16),
    copyright: readAsciiField(bytes, 0x0110, 16),
    domesticTitle: readAsciiField(bytes, 0x0120, 48),
    overseasTitle: readAsciiField(bytes, 0x0150, 48),
    serialNumber: readAsciiField(bytes, 0x0180, 14),
    headerChecksum: readUint16BE(bytes, ROM_CONSTANTS.CHECKSUM_OFFSET),
    romStart: readUint32BE(bytes, 0x01A0),
    romEnd: readUint32BE(bytes, 0x01A4),
    region: readAsciiField(bytes, 0x01F0, 16)
  };
}

/**
 * Reads a File object and puts its Uint8Array bytes into state.romBytes.
 */
export async function putRomFromFile(file, state, onLog) {
  if (!file) {
    throw new Error("No file selected.");
  }

  const lowerName = file.name.toLowerCase();
  const hasValidExt = ROM_CONSTANTS.ACCEPTED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );

  if (!hasValidExt) {
    onLog?.(`Warning: "${file.name}" does not end in .bin/.md; attempting binary read anyway.`);
  }

  if (file.size === 0) {
    throw new Error("Selected ROM file is empty (0 bytes).");
  }

  if (file.size > ROM_CONSTANTS.MAX_SIZE_BYTES) {
    throw new Error(`ROM file exceeds ${ROM_CONSTANTS.MAX_SIZE_BYTES / (1024 * 1024)} MB limit.`);
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const header = parseGenesisHeader(bytes);
  const crc32 = computeCrc32(bytes);

  state.romLoaded = true;
  state.romFileName = file.name;
  state.romBytes = bytes;
  state.romHeader = header;
  state.romCrc32 = crc32;

  // Ensure level grid exists once a ROM is loaded
  if (!state.level.tiles || state.level.tiles.length === 0) {
    state.level.tiles = new Uint16Array(state.level.width * state.level.height);
  }

  onLog?.(
    `Loaded ROM "${file.name}" (${bytes.length.toLocaleString()} bytes, CRC32: 0x${crc32
      .toString(16)
      .toUpperCase()
      .padStart(8, "0")}).`
  );

  return {
    fileName: file.name,
    size: bytes.length,
    crc32,
    header
  };
}

/**
 * Clears the loaded ROM so the stage goes back to empty/unloaded.
 */
export function clearRomFromApp(state, onLog) {
  state.romLoaded = false;
  state.romFileName = null;
  state.romBytes = null;
  state.romHeader = null;
  state.romCrc32 = null;
  state.entities = [];
  onLog?.("Unloaded ROM. Stage set to empty.");
}
