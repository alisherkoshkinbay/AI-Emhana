#!/usr/bin/env node
/**
 * AI Емхана — бір командамен іске қосу (Windows / macOS / Linux):
 *
 *     node start.mjs
 *
 * 1. backend кітапханаларын орнатады (бірінші рет, 1–3 минут)
 * 2. frontend/dist жоқ болса — сайтты құрастырады (архивте дайын тұр)
 * 3. Python AI-сервисін қосады (Python 3.9+ болса; scikit-learn жоқ болса — орнатады).
 *    Python жоқ болса — жоба бәрібір жұмыс істейді (Node.js моделі)
 * 4. серверді қосады: дерекқор (PGlite) өзі жасалады, демо деректер толтырылады
 * 5. сервер дайын болғанда браузерді ашады: http://localhost:4000
 */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const backend = path.join(root, "backend");
const frontend = path.join(root, "frontend");
const PORT = process.env.PORT ?? "4000";
const URL = `http://localhost:${PORT}`;
const isWin = process.platform === "win32";

const [major] = process.versions.node.split(".").map(Number);
if (major < 20) { console.error(`Node.js 20 немесе жаңасы керек (сізде ${process.versions.node}). https://nodejs.org`); process.exit(1); }

function run(cmd, args, cwd) {
  console.log(`\n>>> ${cmd} ${args.join(" ")}   (${path.relative(root, cwd) || "."})`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWin });
  if (r.status !== 0) { console.error(`\nҚате: "${cmd} ${args.join(" ")}" орындалмады. Жоғарыдағы хабарды қараңыз.`); process.exit(1); }
}

// First run: create backend/.env with a random JWT secret (the Gemini key is pasted there later)
const envFile = path.join(backend, ".env");
if (!existsSync(envFile)) {
  copyFileSync(path.join(backend, ".env.example"), envFile);
  writeFileSync(envFile, readFileSync(envFile, "utf8").replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString("hex")}`));
  console.log(">>> backend/.env жасалды (нақты AI үшін оған GEMINI_API_KEY қойыңыз)");
}

if (!existsSync(path.join(backend, "node_modules", "tsx"))) run("npm", ["install", "--no-audit", "--no-fund"], backend);
if (!existsSync(path.join(frontend, "dist", "index.html"))) {
  if (!existsSync(path.join(frontend, "node_modules"))) run("npm", ["install", "--no-audit", "--no-fund"], frontend);
  run("npm", ["run", "build"], frontend);
}

// ---- optional Python AI service (scikit-learn). Any problem here only prints a note.
let aiService = null;
const aiDir = path.join(root, "ai-service");
function findPython() {
  for (const cmd of isWin ? ["py", "python", "python3"] : ["python3", "python"]) {
    const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info >= (3, 9))"], { shell: isWin, encoding: "utf8" });
    if (r.status === 0 && r.stdout.includes("True")) return cmd;
  }
  return null;
}
if (process.env.NO_PYTHON !== "1" && existsSync(path.join(aiDir, "server.py"))) {
  const py = findPython();
  if (!py) console.log("\n>>> Python табылмады — AI тек Node.js моделімен жұмыс істейді (бұл қалыпты).");
  else {
    const hasSk = () => spawnSync(py, ["-c", "import sklearn"], { shell: isWin }).status === 0;
    if (!hasSk()) {
      console.log("\n>>> Python AI-сервисі үшін scikit-learn орнатылып жатыр (бір рет, 1–2 минут)...");
      spawnSync(py, ["-m", "pip", "install", "--user", "-r", "requirements.txt"], { cwd: aiDir, stdio: "inherit", shell: isWin });
    }
    if (hasSk()) {
      console.log("\n>>> Python AI-сервисі қосылып жатыр: http://127.0.0.1:8001");
      aiService = spawn(py, ["server.py"], { cwd: aiDir, stdio: "inherit", shell: isWin });
      aiService.on("error", () => { aiService = null; });
    } else console.log("\n>>> scikit-learn орнатылмады — AI тек Node.js моделімен жұмыс істейді.");
  }
}

console.log(`\n>>> Сервер іске қосылып жатыр... (бірінші рет дерекқор мен демо деректер жасалады)`);
const server = spawn("npx", ["tsx", "src/index.ts"], {
  cwd: backend, stdio: "inherit", shell: isWin,
  env: { ...process.env, PORT, FRONTEND_DIST: "../frontend/dist" },
});

// Open the browser only when the API really answers
(async () => {
  for (let i = 0; i < 180; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const res = await fetch(`${URL}/api/health`);
      if (res.ok) {
        console.log(`\n>>> Дайын! Браузер ашылып жатыр: ${URL}   (тоқтату: Ctrl+C)\n`);
        const opener = isWin ? ["cmd", ["/c", "start", "", URL]] : process.platform === "darwin" ? ["open", [URL]] : ["xdg-open", [URL]];
        spawn(opener[0], opener[1], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
        return;
      }
    } catch { /* not ready yet */ }
  }
})();

const stop = () => { aiService?.kill(); server.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
server.on("exit", (code) => { aiService?.kill(); process.exit(code ?? 0); });
