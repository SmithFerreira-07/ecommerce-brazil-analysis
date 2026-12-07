import path from "node:path";
import { ensureReady } from "./bootstrap";

const rootDir = path.resolve(import.meta.dir, "..");

await ensureReady(rootDir);

const children = [
  Bun.spawn(
    ["uv", "run", "uvicorn", "olist_dashboard.api:app", "--host", "127.0.0.1", "--port", "8000", "--reload"],
    {
      cwd: path.join(rootDir, "backend"),
      stdout: "inherit",
      stderr: "inherit",
      stdin: "ignore",
    },
  ),
  Bun.spawn(["bun", "run", "dev"], {
    cwd: path.join(rootDir, "frontend"),
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  }),
];

let shuttingDown = false;

async function shutdown(code: number) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    try {
      child.kill();
    } catch {
      // The child process has already stopped.
    }
  }

  await Promise.allSettled(children.map((child) => child.exited));
  process.exit(code);
}

process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));

const firstExit = await Promise.race(
  children.map(async (child) => ({ code: await child.exited })),
);

await shutdown(firstExit.code ?? 0);
