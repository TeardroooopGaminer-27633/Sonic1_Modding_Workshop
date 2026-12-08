// app.js — Main Sonic 1 Modding Workshop controller

import { putRomFromFile, clearRomFromApp } from "./rom_put.js";
import {
  DEFAULT_ROM_LEVEL_OFFSET,
  createLevelData,
  loadLevelFromRomBytes,
  setLevelTile,
  addLevelObject,
  clearLevelTiles
} from "./level_editing.js";
import { patchRomBytes, saveRomBin } from "./rom_save.js";

export const appState = {
  romLoaded: false,
  romFileName: null,
  romBytes: null,
  romHeader: null,
  romCrc32: null,
  dirty: false,
  selectedTile: 0x41,
  toolMode: "paint",
  level: createLevelData(64, 16, DEFAULT_ROM_LEVEL_OFFSET),
  entities: [],
  logs: []
};

function log(message) {
  const timestamp = new Date().toLocaleTimeString();
  const entry = `[${timestamp}] ${message}`;
  appState.logs.unshift(entry);
  const logEl = document.getElementById("workshop-log");
  if (logEl) {
    logEl.textContent = appState.logs.slice(0, 40).join("\n");
  }
  console.log(entry);
}

function updateRomInfoUI() {
  const statusEl = document.getElementById("rom-status");
  const headerEl = document.getElementById("rom-header-info");
  const saveBtn = document.getElementById("btn-save-rom");

  if (!appState.romLoaded || !appState.romBytes) {
    if (statusEl) statusEl.textContent = "Status: NO ROM LOADED (Empty Stage)";
    if (headerEl) headerEl.textContent = "No ROM data loaded.";
    if (saveBtn) saveBtn.disabled = true;
    return;
  }

  if (saveBtn) saveBtn.disabled = false;
  const crcHex = (appState.romCrc32 >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const chkHex = (appState.romHeader?.headerChecksum ?? 0)
    .toString(16)
    .toUpperCase()
    .padStart(4, "0");

  if (statusEl) {
    statusEl.textContent = `Status: Loaded "${appState.romFileName}" (${appState.romBytes.length.toLocaleString()} bytes) ${
      appState.dirty ? "• Unsaved Changes" : "• Saved"
    }`;
  }

  if (headerEl && appState.romHeader) {
    headerEl.textContent = [
      `Title (Overseas): ${appState.romHeader.overseasTitle || "(none)"}`,
      `Title (Domestic): ${appState.romHeader.domesticTitle || "(none)"}`,
      `Serial: ${appState.romHeader.serialNumber || "(none)"}`,
      `Checksum ($018E): 0x${chkHex}`,
      `CRC32: 0x${crcHex}`
    ].join("\n");
  }
}

export function renderStage(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;

  ctx.clearRect(0, 0, w, h);

  if (!appState.romLoaded || !appState.romBytes) {
    ctx.fillStyle = "#060b1c";
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#7ee787";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "center";
    ctx.fillText("NO ROM LOADED — EMPTY STAGE", w / 2, h / 2 - 8);
    ctx.fillStyle = "#8b949e";
    ctx.font = "12px monospace";
    ctx.fillText("Upload a .bin or .md ROM file to enable level & ROM editing", w / 2, h / 2 + 16);
    return;
  }

  ctx.fillStyle = "#0b192c";
  ctx.fillRect(0, 0, w, h);

  const tileSize = appState.level.tileSize || 16;
  const cols = Math.min(appState.level.width, Math.floor(w / tileSize));
  const rows = Math.min(appState.level.height, Math.floor(h / tileSize));
  const romOffset = appState.level.romOffset ?? DEFAULT_ROM_LEVEL_OFFSET;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const addr = romOffset + r * appState.level.width + c;
      if (addr >= appState.romBytes.length) continue;
      const b = appState.romBytes[addr];
      if (b === 0) continue;

      const red = (b * 5) & 0xFF;
      const green = (b * 11) & 0xFF;
      const blue = (b * 17) & 0xFF;
      ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      ctx.fillRect(c * tileSize, r * tileSize, tileSize - 1, tileSize - 1);
    }
  }

  for (const ent of appState.entities) {
    ctx.fillStyle = "#f2cc60";
    ctx.beginPath();
    ctx.arc(ent.x, ent.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function parseHexInput(rawText) {
  const cleaned = String(rawText ?? "").trim().replace(/^(0x|\$)/i, "");
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) {
    return NaN;
  }
  return Number.parseInt(cleaned, 16);
}

function bindEvents(canvas) {
  const romInput = document.getElementById("rom-file-input");
  const offsetInput = document.getElementById("level-rom-offset");
  const clearRomBtn = document.getElementById("btn-clear-rom");
  const saveRomBtn = document.getElementById("btn-save-rom");
  const clearLevelBtn = document.getElementById("btn-clear-level");
  const tileByteInput = document.getElementById("tile-byte-input");
  const toolSelect = document.getElementById("tool-mode-select");
  const patchForm = document.getElementById("hex-patch-form");

  romInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await putRomFromFile(file, appState, log);
      const startOffset = parseHexInput(offsetInput?.value);
      loadLevelFromRomBytes(
        appState,
        Number.isNaN(startOffset) ? DEFAULT_ROM_LEVEL_OFFSET : startOffset,
        64,
        16,
        log
      );
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Error loading ROM: ${err.message}`);
    }
  });

  offsetInput?.addEventListener("change", () => {
    if (!appState.romLoaded) return;
    const nextOffset = parseHexInput(offsetInput.value);
    if (Number.isNaN(nextOffset)) {
      log("Invalid ROM grid offset hex value.");
      return;
    }
    loadLevelFromRomBytes(appState, nextOffset, 64, 16, log);
    renderStage(canvas);
  });

  clearRomBtn?.addEventListener("click", () => {
    clearRomFromApp(appState, log);
    if (romInput) romInput.value = "";
    updateRomInfoUI();
    renderStage(canvas);
  });

  saveRomBtn?.addEventListener("click", () => {
    try {
      saveRomBin(appState, { fixChecksum: true }, log);
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Error saving ROM: ${err.message}`);
    }
  });

  clearLevelBtn?.addEventListener("click", () => {
    try {
      clearLevelTiles(appState);
      log("Cleared ROM byte grid range to 0x00.");
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Error clearing level: ${err.message}`);
    }
  });

  tileByteInput?.addEventListener("change", (e) => {
    const parsed = parseHexInput(e.target.value);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0xFF) {
      appState.selectedTile = parsed;
    }
  });

  toolSelect?.addEventListener("change", (e) => {
    appState.toolMode = e.target.value;
  });

  canvas?.addEventListener("click", (e) => {
    if (!appState.romLoaded) {
      log("Stage is empty because no ROM is loaded.");
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(e.clientX - rect.left);
    const y = Math.floor(e.clientY - rect.top);
    const tileSize = appState.level.tileSize || 16;
    const col = Math.floor(x / tileSize);
    const row = Math.floor(y / tileSize);

    if (appState.toolMode === "paint") {
      setLevelTile(appState, col, row, appState.selectedTile);
    } else if (appState.toolMode === "erase") {
      setLevelTile(appState, col, row, 0);
    } else if (appState.toolMode === "object") {
      addLevelObject(appState, { type: "ring", x, y });
    }

    updateRomInfoUI();
    renderStage(canvas);
  });

  patchForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const patchOffsetInput = document.getElementById("patch-offset");
    const patchValueInput = document.getElementById("patch-value");

    const offset = parseHexInput(patchOffsetInput?.value);
    const value = parseHexInput(patchValueInput?.value);

    if (Number.isNaN(offset)) {
      log("Patch error: Enter a valid hexadecimal offset (for example, 0120).");
      return;
    }

    if (Number.isNaN(value) || value < 0 || value > 0xFF) {
      log("Patch error: Enter a valid hexadecimal byte between 00 and FF.");
      return;
    }

    try {
      patchRomBytes(appState, [{ offset, value }]);
      log(
        `Patched byte 0x${value.toString(16).toUpperCase().padStart(2, "0")} at ROM offset 0x${offset
          .toString(16)
          .toUpperCase()}`
      );
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Patch error: ${err.message}`);
    }
  });
}

window.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("stage-canvas");
  bindEvents(canvas);
  updateRomInfoUI();
  renderStage(canvas);
  log("Workshop initialized. Stage is empty until a ROM is uploaded.");
});
