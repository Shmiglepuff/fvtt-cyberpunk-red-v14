import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import {
  clearRunState,
  newWorldId,
  resolveHarnessConfig,
  SYSTEM_NAME,
  worldDir,
  PLAYER_CHARACTER_NAME,
  PLAYER_NAME,
  PLAYER_STORAGE_STATE,
  removeWorld,
  STORAGE_STATE,
  writeSession,
} from "../../tools/playwright/config/harness-config.mjs";
import {
  startFoundry,
  stopFoundry,
} from "../../tools/playwright/server/foundry-server.mjs";
import {
  createPlayerWithCharacter,
  driveSetup,
  joinAsGM,
  joinAsUser,
} from "../../tools/playwright/setup/foundry-setup.mjs";

async function saveClient(page, path) {
  await page.evaluate(async () => {
    await game.settings.set("core", "noCanvas", true);
  });
  await page.context().storageState({ path });
}

// World restarts invalidate both clients. Rejoin the test player as well as
// the GM before resuming the rest of the suite.
export async function saveWorldSessions(page, config) {
  if (
    !(await page.evaluate(() => game.user.role === CONST.USER_ROLES.GAMEMASTER))
  ) {
    throw new Error(
      "Cannot save the test GM session without a full Gamemaster",
    );
  }
  await saveClient(page, STORAGE_STATE);
  // When invoked inside a test, newContext otherwise inherits the project's
  // GM storageState. Logging in the second user would reassign that session.
  const playerContext = await page
    .context()
    .browser()
    .newContext({
      storageState: { cookies: [], origins: [] },
    });
  try {
    const playerPage = await playerContext.newPage();
    await playerPage.addInitScript(() =>
      localStorage.setItem("core.noCanvas", "true"),
    );
    await joinAsUser(playerPage, config, PLAYER_NAME);
    if (
      !(await playerPage.evaluate(
        (name) => game.user.name === name && !game.user.isGM,
        PLAYER_NAME,
      ))
    ) {
      throw new Error("Expected an independent non-GM test player");
    }
    await saveClient(playerPage, PLAYER_STORAGE_STATE);
  } finally {
    await playerContext.close();
  }
}

export default async function globalSetup() {
  const worldId = newWorldId();
  const config = resolveHarnessConfig({ mode: "test" });
  // Foundry 14's first-run /create flow is separate from the setup UI.
  // Seed only the manifest of our own fresh world and let Foundry initialize it.
  const precreate = Number.parseInt(config.version, 10) >= 14;
  if (precreate) {
    const dir = worldDir(config.dataPath, worldId);
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "world.json"),
      JSON.stringify({
        id: worldId,
        title: worldId,
        system: SYSTEM_NAME,
        compatibility: { minimum: "14", verified: config.version },
        coreVersion: config.version,
        packs: [],
        flags: {},
      }),
      { flag: "wx" },
    );
  }
  const { child } = await startFoundry({
    config,
    mode: "test",
    silent: true,
    worldId: precreate ? worldId : undefined,
  });
  writeSession({
    config,
    worldId,
    pid: child.pid,
    mode: "test",
    ephemeral: true,
  });

  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage();
    // Avoid starting WebGL for login. Canvas tests enable it in their own context.
    await page.addInitScript(() =>
      localStorage.setItem("core.noCanvas", "true"),
    );
    await driveSetup(page, { config, worldId });
    await joinAsGM(page, config);
    await page.evaluate(async (id) => {
      if (game.world.id !== id) throw new Error("Unexpected Playwright world");
      await game.settings.set(game.system.id, "autoOpenCharacterWizard", false);
    }, worldId);
    await createPlayerWithCharacter(page, {
      userName: PLAYER_NAME,
      characterName: PLAYER_CHARACTER_NAME,
    });
    await saveWorldSessions(page, config);
  } catch (error) {
    await browser.close().catch(() => {});
    await stopFoundry(child).catch(() => {});
    await removeWorld(config.dataPath, worldId).catch(() => {});
    clearRunState();
    throw error;
  } finally {
    await browser.close().catch(() => {});
  }
}
