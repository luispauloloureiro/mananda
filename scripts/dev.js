// Sobe o Vite (renderer) e depois o Electron apontando para o servidor de desenvolvimento.
const { spawn } = require("node:child_process");
const path = require("node:path");

async function main() {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: path.join(__dirname, "..", "vite.config.mjs") });
  await server.listen();
  const electronBin = require("electron");
  const child = spawn(electronBin, ["."], {
    cwd: path.join(__dirname, ".."),
    stdio: "inherit",
    env: { ...process.env, MANANDA_DEV_URL: "http://localhost:5173/" },
  });
  child.on("exit", async (code) => {
    await server.close();
    process.exit(code ?? 0);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
