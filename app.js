patchForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const offsetInput = document.getElementById("patch-offset");
  const valueInput = document.getElementById("patch-value");

  const rawOffset = (offsetInput?.value ?? "").trim().replace(/^(0x|\$)/i, "");
  const rawValue = (valueInput?.value ?? "").trim().replace(/^(0x|\$)/i, "");

  if (!rawOffset || !rawValue) {
    log("Patch error: Enter both a hex offset and a hex byte value.");
    return;
  }

  const offset = Number.parseInt(rawOffset, 16);
  const value = Number.parseInt(rawValue, 16);

  if (Number.isNaN(offset) || Number.isNaN(value) || value < 0 || value > 0xFF) {
    log("Patch error: Offset and byte must be valid hex values (byte: 00–FF).");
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
