import fs from "node:fs";
import path from "node:path";
import gulp from "gulp";
import * as BuildTools from "./gulp/build.mjs";
import * as ImageTools from "./gulp/images.mjs";
import * as CssTools from "./gulp/css.mjs";
import { normalizeVersionHeadings } from "./scripts/changelog-versions.mjs";
import { MarkdownUtils } from "./gulp/utils/MarkdownUtils.mjs";
import { buildChangelog } from "./gulp/changelog.mjs";
import { buildCredits } from "./gulp/credits.mjs";
import { PackUtils } from "./gulp/utils/PackUtils.mjs";
import { cprTransformEntry } from "./gulp/utils/cprPackData.mjs";
import Config from "./gulp/config.mjs";

// DevMode defaults are project-specific, so they live here rather than in the
// shared build system. Merged with any `devMode` block in foundryconfig.json.
const DEV_MODE_DEFAULTS = {
  migrations: {
    enforceMinimumVersion: true,
    remigrateAlreadyMigrated: false,
    batchMigrations: true,
    migrateSystemCompendia: false,
    migrateDlcCompendia: false,
    simulateMigrationError: false,
    app: {
      returnToSetup: true,
      modal: true,
    },
  },
};

const config = new Config({
  manifestFile: "src/system.json",
  // Code, data, templates, and fonts are copied as-is; CSS is compiled and
  // images are processed by their own tasks; packs are compiled.
  staticExts: [".js", ".json", ".hbs", ".ttf", ".ogg", ".wav", ".txt"],
  imageExts: [".svg", ".png", ".webp", ".jpg", ".jpeg", ".webm"],
  excludeDirs: ["packs", "night-city"],
  css: { enabled: true },
  changelog: { enabled: true, packName: "other_changelog" },
  credits: { enabled: true, packName: "other_credits" },
  devMode: {
    enabled: true,
    outPath: "modules/system/devMode.js",
    defaults: DEV_MODE_DEFAULTS,
  },
  babele: { enabled: true },
  packs: {
    transformEntry: cprTransformEntry,
    stats: true,
    lastModifiedBy: "00CPRCBuildBot00",
    excludePacks: [
      "internal_skills",
      "other_changelog",
      "other_credits",
      "other_scenes",
      "other_macros",
      "dlc_scenes",
      "dlc_macros",
      "elflines_macros",
    ],
    generatedPacks: ["other_changelog", "other_credits"],
    babeleMappings: { dvTable: "system.dvTable" },
  },
});

/**
 * Custom manifest builder that preserves GitHub release URLs and relationships
 * instead of rewriting them to placeholder GitLab URLs.
 */
function buildGithubManifest(done) {
  try {
    const srcManifestPath = path.join(config.root, "src", "system.json");
    const manifest = JSON.parse(fs.readFileSync(srcManifestPath, "utf8"));
    const ghRefTag =
      process.env.GITHUB_REF_TYPE === "tag" ? process.env.GITHUB_REF_NAME : "";
    const tag = process.env.RELEASE_TAG || ghRefTag || "";
    const version =
      process.env.RELEASE_VERSION ||
      (tag ? tag.replace(/^v/, "") : manifest.version);
    const ghRepo = process.env.GITHUB_REPOSITORY;

    manifest.version = version;
    if (ghRepo) {
      const releaseTag = tag || `v${version}`;
      manifest.url = `https://github.com/${ghRepo}`;
      manifest.manifest = `https://github.com/${ghRepo}/releases/latest/download/system.json`;
      manifest.download = `https://github.com/${ghRepo}/releases/download/${releaseTag}/${manifest.id}.zip`;
    } else if ((tag || process.env.RELEASE_VERSION) && manifest.download) {
      const releaseTag = tag || `v${version}`;
      manifest.download = manifest.download.replace(
        /\/releases\/download\/[^/]+\//,
        `/releases/download/${releaseTag}/`,
      );
    }

    fs.mkdirSync(config.buildDirPath, { recursive: true });
    fs.writeFileSync(
      path.join(config.buildDirPath, "system.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    done();
  } catch (err) {
    done(err);
  }
}

gulp.task("generateEnvFile", BuildTools.generateEnvFile(config));
gulp.task("cleanBuildDir", BuildTools.cleanBuildDir(config));
gulp.task("buildManifest", buildGithubManifest);
gulp.task("copyStaticAssets", BuildTools.copyStaticAssets(config));
gulp.task("generateDevMode", BuildTools.generateDevMode(config));
gulp.task("compileCss", CssTools.compileCss(config));
gulp.task("processImages", ImageTools.processImages(config));
// Keep the shared task's cleanup and language handling. Regenerate only
// translations whose localized or abbreviated headings it cannot recognize.
async function completeChangelogs() {
  if (!config.changelog.enabled) return;
  const pack = config.manifest.packs.find(
    (p) => p.name === config.changelog.packName,
  );
  for (const { lang, name } of config.manifest.languages) {
    const source =
      lang === "en"
        ? config.changelogPath
        : path.join(config.root, "CHANGELOG." + lang + ".md");
    if (!fs.existsSync(source)) continue;
    const markdown = fs.readFileSync(source, "utf8");
    const normalized = normalizeVersionHeadings(markdown);
    if (markdown !== normalized)
      await MarkdownUtils.generateChangelogJournal(
        config,
        normalized,
        name,
        PackUtils.fragmentDir(config, pack),
      );
  }
}
gulp.task(
  "buildChangelog",
  gulp.series(buildChangelog(config), completeChangelogs),
);
gulp.task("buildCredits", buildCredits(config));
gulp.task("compilePacks", PackUtils.compilePacks(config));
gulp.task("extractPacksTask", PackUtils.extractPacks(config));
gulp.task("watchStaticAssets", BuildTools.watchStaticAssets(config));
gulp.task("watchImages", ImageTools.watchImages(config));
gulp.task("watchCss", CssTools.watchCss(config));

// Keep the integrated applications' relative imports, CSS, workers and
// binary map data together. The standard image task re-encodes source art.
async function copyNightCity() {
  await fs.promises.cp(
    path.join(config.root, "src/night-city"),
    path.join(config.buildDirPath, "night-city"),
    { recursive: true },
  );
}

// All asset building, without cleaning first. Used by `watch` so we don't blow
// away the build dir while Foundry holds open file descriptors to the packs.
const assets = gulp.series(
  "generateEnvFile",
  "buildManifest",
  "buildChangelog",
  "buildCredits",
  "compileCss",
  "processImages",
  "copyStaticAssets",
  copyNightCity,
  "compilePacks",
  "generateDevMode",
);

export const build = gulp.series("cleanBuildDir", assets);

// Build the changelog and credits journals, then compile all packs.
export const generatePacks = gulp.series(
  "buildChangelog",
  "buildCredits",
  "compilePacks",
);

// Extract compiled packs back to YAML fragments (also regenerates Babele).
export const extractPacks = gulp.series("extractPacksTask");

// Babele files are regenerated as part of extraction.
export const generateBabele = gulp.series("extractPacksTask");

export const watch = gulp.series(
  assets,
  gulp.parallel("watchStaticAssets", "watchImages", "watchCss"),
);

export default watch;
