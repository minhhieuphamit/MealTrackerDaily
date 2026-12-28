import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = [
  "/",
  "/theme.js",
  "/manifest.webmanifest",
  "/bowl-32.png",
  "/bowl-180.png",
  "/bowl-192.png",
  "/bowl-512.png",
  "/bowl-maskable.png",
  ...readdirSync("dist/assets").map((n) => "/assets/" + n),
];
const hash = createHash("sha256");
for (const f of files)
  hash.update(readFileSync("dist" + (f === "/" ? "/index.html" : f)));
writeFileSync(
  "dist/sw.js",
  "const files=" +
    JSON.stringify(files) +
    ',nameCache="meal-' +
    hash.digest("hex").slice(0, 16) +
    '";\n' +
    readFileSync("scripts/sw.js", "utf8"),
);
