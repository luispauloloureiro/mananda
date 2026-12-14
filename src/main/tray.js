const { Tray, Menu, nativeImage } = require("electron");

// Ícone gerado em código (círculo roxo) para não depender de arquivo binário.
function buildIcon() {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const i = (y * size + x) * 4;
      if (d <= 14) {
        const t = y / size;
        buf[i] = Math.round(139 - 40 * t); // R
        buf[i + 1] = Math.round(92 + 20 * t); // G
        buf[i + 2] = 246; // B
        buf[i + 3] = 255;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function createTray({ onOpen, onQuit }) {
  const tray = new Tray(buildIcon());
  tray.setToolTip("Mananda");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Abrir Mananda", click: onOpen },
      { type: "separator" },
      { label: "Sair", click: onQuit },
    ])
  );
  tray.on("click", onOpen);
  return tray;
}

module.exports = { createTray };
