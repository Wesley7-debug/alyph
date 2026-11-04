import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, "apps/api/.env");
const envExamplePath = resolve(root, "apps/api/.env.example");

if (!existsSync(envPath)) {
  copyFileSync(envExamplePath, envPath);
  console.log("-> Created apps/api/.env from apps/api/.env.example");
}

function run(command) {
  const result = spawnSync(command, {
    cwd: root,
    stdio: "inherit",
    shell: true,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("npm run db:push");
run("npm run db:seed");

console.log("\nAlyph is ready.\n");
console.log("  Start the app:  npm run dev");
console.log("  Web:            http://localhost:5173");
console.log("  API:            http://localhost:4000/api/health");
console.log("  Demo login:     demo@alyph.app / alyph1234\n");
