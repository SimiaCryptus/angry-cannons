import { test, expect } from "@playwright/test";
import {
  defineEpisode,
  demoClick,
  demoClickPoint,
  demoSelect,
  demoType,
  findEditableFortressPoint,
  showIntroSplash,
  showOutroSplash,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Press B or click Build at any time to open the three-D Voxel Worldbuilder — complete with Z-mirror symmetry, undo and redo, and instant playtesting.",
  paint:
    "Select TNT, enable mirror symmetry, and click directly on the fortress in three-D space to place explosive charges on both sides at once.",
  generate:
    "Switch to the Generate tab to dial in procedural towers, bridges, or bunkers with any deterministic seed.",
  share:
    "Under Share, name your custom range, save it to your local library, or encode the entire voxel world into a zero-backend URL hash.",
  themes:
    "Angry Cannons also ships with ten perceptual ThemeCAD palettes — including Canyon Pop, Synthwave, and Acme Carnival — plus a Lock Theme toggle.",
  synth:
    "Finally, open the Tartlet Synth drawer to inspect the live adaptive procedural soundtrack that responds to combos, blasts, and last-shot tension.",
  closing:
    "That is Angry Cannons — structural voxel physics, cartoon ordnance, custom worlds, and procedural audio in one zero-dependency browser game.",
} as const;

defineEpisode(
  test,
  {
    slug: "04-worldbuilder-themes-audio",
    title: "Episode 4 — 3D Worldbuilder, Themes & Adaptive Audio",
    testTitle: "Episode 4: 3D Worldbuilder, URL sharing, ThemeCAD palettes, and Tartlet Synth",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 4",
      title: "3D Worldbuilder, Themes & Adaptive Audio",
      subtitle:
        "Sculpt custom voxel fortresses, share via URL, switch ThemeCAD palettes, and open Tartlet Synth.",
      commands: ["Build (B)", "Generate", "Share (#level=)", "ThemeCAD & Synth"],
    });

    await page.goto(appUrl);
    await waitForGameReady(page);

    // 1. Open 3D Voxel Worldbuilder
    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoClick(page, page.locator("#btn-editor"), paced, 350);
      await expect(page.locator("#editor-panel")).toHaveClass(/open/);
    });

    // Paint mirrored TNT directly on the 3D fortress
    await narrator.speakDuring(page, NARRATION.paint, async () => {
      await demoClick(page, page.locator('[data-mat-id="6"]'), paced, 250);
      await demoClick(page, page.locator("#editor-mirror"), paced, 250);
      const pt = await findEditableFortressPoint(page);
      if (pt) {
        await demoClickPoint(page, pt.x, pt.y, paced, { postPauseMs: 350 });
      }
      await demoClick(page, page.locator("#btn-undo"), paced, 250);
      await demoClick(page, page.locator("#btn-redo"), paced, 300);
    });
    await demo.capture(
      page,
      "worldbuilder-paint",
      "3D Voxel Worldbuilder Paint tab with TNT selected, Z-mirror symmetry enabled, and Undo/Redo controls.",
    );

    // 2. Programmatic Generator tab
    await narrator.speakDuring(page, NARRATION.generate, async () => {
      await demoClick(
        page,
        page.locator('.editor-tab-btn[data-tab="tab-gen"]'),
        paced,
        300,
      );
      await demoSelect(page, page.locator("#gen-select"), "tower", paced, 300);
      await demoClick(page, page.locator("#btn-generate"), paced, 450);
    });
    await demo.capture(
      page,
      "worldbuilder-generate",
      "Procedural generator form inside the Worldbuilder creating a fresh multi-story voxel tower.",
    );

    // 3. Share tab (name, save local, copy link, then Playtest)
    await narrator.speakDuring(page, NARRATION.share, async () => {
      await demoClick(
        page,
        page.locator('.editor-tab-btn[data-tab="tab-share"]'),
        paced,
        300,
      );
      await demoType(page, page.locator("#editor-level-name"), "Demo Citadel", paced, {
        clear: true,
        postPauseMs: 250,
      });
      await demoClick(page, page.locator("#btn-save-local"), paced, 350);
      await expect(page.locator("#saved-levels-list")).toContainText("Demo Citadel");
      await demoClick(page, page.locator("#btn-copy-link"), paced, 350);
    });
    await demo.capture(
      page,
      "worldbuilder-share",
      "Zero-backend sharing tab with local saved levels and #level= URL hash export.",
    );

    // Exit editor to playtest
    await demoClick(page, page.locator("#btn-playtest"), paced, 350);
    await expect(page.locator("#editor-panel")).not.toHaveClass(/open/);

    // 4. ThemeCAD perceptual palette switching + Lock Theme
    await narrator.speakDuring(page, NARRATION.themes, async () => {
      const canyonChip = page.locator('#theme-picker .theme-chip[data-theme-id="canyonPop"]');
      const synthChip = page.locator('#theme-picker .theme-chip[data-theme-id="synthwave"]');
      const acmeChip = page.locator('#theme-picker .theme-chip[data-theme-id="acmeCarnival"]');

      await demoClick(page, canyonChip, paced, 500);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "canyonPop");

      await demoClick(page, synthChip, paced, 500);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "synthwave");

      await demoClick(page, acmeChip, paced, 500);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "acmeCarnival");

      await demoClick(page, page.locator("#lock-theme"), paced, 300);
    });
    await demo.capture(
      page,
      "themecad-palettes",
      "ThemeCAD perceptual palette switcher active on Acme Carnival with Lock Theme enabled.",
    );

    // 5. Tartlet Synth Drawer
    await narrator.speakDuring(page, NARRATION.synth, async () => {
      await demoClick(page, page.locator("#btn-synth"), paced, 500);
      await expect(page.locator("#audio-drawer")).toHaveClass(/open/);
      if (paced) await page.waitForTimeout(1000);
    });
    await demo.capture(
      page,
      "tartlet-synth-drawer",
      "Collapsible Tartlet procedural audio synth drawer showing the adaptive soundtrack player.",
    );

    await demoClick(page, page.locator("#btn-synth"), paced, 250);
    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
