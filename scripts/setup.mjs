import {
  copyFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

for (const app of ["server", "client"]) {
  const envPath = resolve(root, `${app}/.env`);
  const envExamplePath = resolve(root, `${app}/.env.example`);

  if (!existsSync(envPath)) {
    copyFileSync(envExamplePath, envPath);
    console.log(`-> Created ${app}/.env from ${app}/.env.example`);

    if (app === "server") {
      const envContents = readFileSync(envPath, "utf8");
      const generatedKey = randomBytes(32).toString("base64");
      writeFileSync(
        envPath,
        envContents.replace(
          /^TOKEN_ENCRYPTION_KEY=.*$/m,
          `TOKEN_ENCRYPTION_KEY="${generatedKey}"`,
        ),
        "utf8",
      );
      console.log("-> Generated TOKEN_ENCRYPTION_KEY");
    }
  }
}

console.log("\nAlyph environment is ready.\n");
console.log("  Start the app:  npm run dev");
console.log("  Client:         http://localhost:5173");
console.log("  Server:         http://localhost:4000/api/health");
console.log("  Sign in:        request a Neon Auth magic link on /login\n");
console.log(
  "No migrations were applied. The committed migrations belong to the",
);
console.log(
  "previous product; create a new baseline when the new schema is ready.\n",
);
