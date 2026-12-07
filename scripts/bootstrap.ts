import { existsSync } from "node:fs";
import path from "node:path";

async function runStep(label: string, cmd: string[], cwd: string) {
  console.log(`\n==> ${label}`);
  const proc = Bun.spawn(cmd, {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  });
  const code = await proc.exited;
  if (code !== 0) {
    process.exit(code);
  }
}

export async function ensureReady(rootDir: string) {
  const backendDir = path.join(rootDir, "backend");
  const frontendDir = path.join(rootDir, "frontend");
  const dbPath = process.env.OLIST_DB_PATH || path.join(rootDir, "data", "olist.duckdb");

  if (!existsSync(path.join(backendDir, ".venv"))) {
    await runStep("Installing backend dependencies", ["uv", "sync"], backendDir);
  }

  if (!existsSync(path.join(frontendDir, "node_modules"))) {
    await runStep("Installing frontend dependencies", ["bun", "install"], frontendDir);
  }

  if (!existsSync(dbPath)) {
    await runStep("Downloading dataset and building DuckDB", ["uv", "run", "olist-fetch"], backendDir);
  }
}
