// app.js — Main Sonic 1 Modding Workshop application entry point

import { putRomFromFile, clearRomFromApp } from "./rom_put.js";
import {
  createLevelData,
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
  selectedTile: 1,
  toolMode: "paint", // "paint" | "erase" | "object"
  level: createLevelData(64, 16, 0),
  entities: [],
  logs: []
};

function log(message) {
  const timestamp = new Date().toLocaleTimeString();
  const entry = `[${timestamp}] ${message}`;
  appState.logs.unshift(entry);
  const logEl = document.getElementById("workshop-log");
  if (logEl) {
    logEl.textContent = appState.logs.slice(0, 30).join("\n");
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

  // If no ROM is loaded, keep the stage strictly EMPTY
  if (!appState.romLoaded || !appState.romBytes) {
    ctx.fillStyle = "#060b1c";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(0, 255, 102, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#7ee787";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "center";
    ctx.fillText("NO ROM LOADED — EMPTY STAGE", w / 2, h / 2 - 8);
    ctx.fillStyle = "#8b949e";
    ctx.font = "12px monospace";
    ctx.fillText("Upload a .bin or .md ROM file to enable level & ROM editing", w / 2, h / 2 + 16);
    return;
  }

  // ROM is loaded: render background, painted tiles, and placed objects
  ctx.fillStyle = "#102542";
  ctx.fillRect(0, 0, w, h);

  const tileSize = appState.level.tileSize || 16;
  const cols = Math.min(appState.level.width, Math.floor(w / tileSize));
  const rows = Math.min(appState.level.height, Math.floor(h / tileSize));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tileId = appState.level.tiles[r * appState.level.width + c];
      if (tileId > 0) {
        ctx.fillStyle = tileId === 1 ? "#2ea043" : tileId === 2 ? "#8b5a2b" : "#388bfd";
        ctx.fillRect(c * tileSize, r * tileSize, tileSize - 1, tileSize - 1);
      }
    }
  }

  for (const ent of appState.entities) {
    ctx.fillStyle = ent.type === "spring" ? "#ff7b72" : "#f2cc60";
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
  const clearRomBtn = document.getElementById("btn-clear-rom");
  const saveRomBtn = document.getElementById("btn-save-rom");
  const clearLevelBtn = document.getElementById("btn-clear-level");
  const tileSelect = document.getElementById("tile-id-select");
  const toolSelect = document.getElementById("tool-mode-select");
  const patchForm = document.getElementById("hex-patch-form");

  romInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await putRomFromFile(file, appState, log);
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Error loading ROM: ${err.message}`);
    }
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
    } catch (err) {
      log(`Error saving ROM: ${err.message}`);
    }
  });

  clearLevelBtn?.addEventListener("click", () => {
    try {
      clearLevelTiles(appState);
      log("Cleared all level tiles.");
      updateRomInfoUI();
      renderStage(canvas);
    } catch (err) {
      log(`Error clearing level: ${err.message}`);
    }
  });

  tileSelect?.addEventListener("change", (e) => {
    appState.selectedTile = Number(e.target.value) || 1;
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
    const offsetInput = document.getElementById("patch-offset");
    const valueInput = document.getElementById("patch-value");

    const offset = parseHexInput(offsetInput?.value);
    const value = parseHexInput(valueInput?.value);

    if (Number.isNaN(offset)) {
      log("Patch error: Enter a valid hexadecimal offset (for example, 0150).");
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
