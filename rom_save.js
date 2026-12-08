// rom_save.js — Apply edits, recalculate Genesis checksum, and save/export .bin

import { ROM_CONSTANTS } from "./rom_put.js";

/**
 * Calculates the standard Sega Genesis 16-bit big-endian sum
 * from 0x0200 to the end of the ROM (padded to even length).
 */
export function calculateGenesisChecksum(bytes) {
  let sum = 0;
  const start = ROM_CONSTANTS.CHECKSUM_START;
  const evenLength = bytes.length - (bytes.length % 2);

  for (let i = start; i < evenLength; i += 2) {
    const word = ((bytes[i] << 8) | bytes[i + 1]) & 0xFFFF;
    sum = (sum + word) & 0xFFFF;
  }

  // If odd byte count, include trailing byte shifted left by 8
  if (bytes.length % 2 === 1) {
    sum = (sum + ((bytes[bytes.length - 1] << 8) & 0xFFFF)) & 0xFFFF;
  }

  return sum >>> 0;
}

export function writeUint16BE(bytes, offset, value) {
  if (offset < 0 || offset + 1 >= bytes.length) {
    throw new Error(`Offset 0x${offset.toString(16)} is out of bounds.`);
  }
  const v = value & 0xFFFF;
  bytes[offset] = (v >>> 8) & 0xFF;
  bytes[offset + 1] = v & 0xFF;
}

export function writeAsciiField(bytes, start, length, text) {
  const clean = String(text ?? "");
  for (let i = 0; i < length; i++) {
    if (start + i >= bytes.length) break;
    bytes[start + i] = i < clean.length ? clean.charCodeAt(i) & 0x7F : 0x20;
  }
}

export function patchRomBytes(state, patches = []) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("No ROM loaded to patch.");
  }

  for (const patch of patches) {
    const offset = Number(patch.offset);
    const value = Number(patch.value) & 0xFF;
    if (Number.isNaN(offset) || offset < 0 || offset >= state.romBytes.length) {
      throw new Error(`Invalid ROM offset: ${patch.offset}`);
    }
    state.romBytes[offset] = value;
  }

  state.dirty = true;
}

export function applyChecksumToRom(state, onLog) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("No ROM loaded.");
  }

  const checksum = calculateGenesisChecksum(state.romBytes);
  if (state.romBytes.length > ROM_CONSTANTS.CHECKSUM_OFFSET + 1) {
    writeUint16BE(state.romBytes, ROM_CONSTANTS.CHECKSUM_OFFSET, checksum);
    if (state.romHeader) {
      state.romHeader.headerChecksum = checksum;
    }
  }

  onLog?.(
    `Genesis checksum updated to 0x${checksum.toString(16).toUpperCase().padStart(4, "0")} at $018E.`
  );
  return checksum;
}

/**
 * Prepares and downloads the modified ROM as a .bin file.
 */
export function saveRomBin(state, options = {}, onLog) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("Cannot save ROM: no ROM is loaded.");
  }

  const fixChecksum = options.fixChecksum !== false;
  if (fixChecksum) {
    applyChecksumToRom(state, onLog);
  }

  const baseName = (state.romFileName || "sonic1_mod").replace(/\.(bin|md|gen|smd)$/i, "");
  const outName = options.fileName || `${baseName}_modded.bin`;

  const blob = new Blob([state.romBytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = outName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  state.dirty = false;
  onLog?.(`Saved "${outName}" (${state.romBytes.length.toLocaleString()} bytes).`);
  return outName;
}
