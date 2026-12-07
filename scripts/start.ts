import path from "node:path";
import { ensureReady } from "./bootstrap";

const rootDir = path.resolve(import.meta.dir, "..");

await ensureReady(rootDir);

console.log("\n==> Building frontend");
const build = Bun.spawn(["bun", "run", "build"], {
  cwd: path.join(rootDir, "frontend"),
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});
const buildCode = await build.exited;
if (buildCode !== 0) {
  process.exit(buildCode);
}

console.log("\n==> Starting server on http://127.0.0.1:8000");
const server = Bun.spawn(
  ["uv", "run", "uvicorn", "olist_dashboard.api:app", "--host", "127.0.0.1", "--port", "8000"],
  {
    cwd: path.join(rootDir, "backend"),
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  },
);

let shuttingDown = false;

async function shutdown(code: number) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    server.kill();
  } catch {
    // The server process has already stopped.
  }
  await server.exited;
  process.exit(code);
}

process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));

process.exit(await server.exited);
