import { verifyRelease } from "./verify-release.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const releaseDir = path.join(root, "release");
const manifestPath = path.join(distDir, "system.json");

if (!fs.existsSync(manifestPath)) {
  throw new Error(
    `Missing built manifest at ${manifestPath}. Run "npm run build" first.`,
  );
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const zipName = `${manifest.id}.zip`;

fs.mkdirSync(releaseDir, { recursive: true });

// Package dist/ contents so system.json sits at the archive root (standard Foundry VTT format)
const zip = new AdmZip();
zip.addLocalFolder(distDir);
const zipPath = path.join(releaseDir, zipName);
zip.writeZip(zipPath);
await verifyRelease(root, new AdmZip(zipPath));

// Copy system.json alongside zip for GitHub Releases latest/download/system.json
fs.copyFileSync(manifestPath, path.join(releaseDir, "system.json"));

const sizeMB = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(
  `Packaged ${zipPath} (${sizeMB} MB) and ${path.join(releaseDir, "system.json")}`,
);
