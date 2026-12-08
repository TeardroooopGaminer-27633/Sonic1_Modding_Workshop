// rom_save.js — ROM byte patching, checksum recalculation, and .BIN export

import { computeCrc32, parseGenesisHeader } from "./rom_put.js";

export function calculateGenesisChecksum(bytes) {
  let sum = 0;
  const start = 0x0200;
  const limit = bytes.length - (bytes.length % 2);
  for (let i = start; i < limit; i += 2) {
    sum = (sum + ((bytes[i] << 8) | bytes[i + 1])) & 0xFFFF;
  }
  return sum;
}

export function applyGenesisChecksum(bytes) {
  if (!bytes || bytes.length < 0x0190) return 0;
  const checksum = calculateGenesisChecksum(bytes);
  bytes[0x018E] = (checksum >>> 8) & 0xFF;
  bytes[0x018F] = checksum & 0xFF;
  return checksum;
}

export function patchRomBytes(state, patches = []) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("No ROM loaded to patch.");
  }
  if (!Array.isArray(patches) || patches.length === 0) {
    throw new Error("No patches provided.");
  }

  for (const patch of patches) {
    const offset = Number(patch?.offset);
    const value = Number(patch?.value);

    if (!Number.isInteger(offset) || offset < 0 || offset >= state.romBytes.length) {
      throw new Error(
        `Offset must be between 0 and 0x${(state.romBytes.length - 1).toString(16).toUpperCase()} (got ${patch?.offset}).`
      );
    }
    if (!Number.isInteger(value) || value < 0 || value > 0xFF) {
      throw new Error(`Byte value must be between 00 and FF (got ${patch?.value}).`);
    }

    state.romBytes[offset] = value & 0xFF;
  }

  state.dirty = true;
}

export function saveRomBin(state, options = { fixChecksum: true }, onLog) {
  if (!state.romLoaded || !state.romBytes) {
    throw new Error("No ROM loaded to save.");
  }

  const outputBytes = new Uint8Array(state.romBytes);
  let newChecksum = ((outputBytes[0x018E] << 8) | outputBytes[0x018F]) & 0xFFFF;

  if (options?.fixChecksum !== false) {
    newChecksum = applyGenesisChecksum(outputBytes);
  }

  state.romBytes = outputBytes;
  state.romHeader = parseGenesisHeader(outputBytes);
  state.romCrc32 = computeCrc32(outputBytes);
  state.dirty = false;

  const baseName = (state.romFileName || "rom").replace(/\.(bin|md|smd)$/i, "");
  const outName = `${baseName}_modded.bin`;

  const blob = new Blob([outputBytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = outName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  onLog?.(
    `Saved "${outName}" (${outputBytes.length.toLocaleString()} bytes, $018E Checksum: 0x${newChecksum
      .toString(16)
      .toUpperCase()
      .padStart(4, "0")}).`
  );
  return outName;
}
