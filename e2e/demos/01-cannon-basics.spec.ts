import { test, expect } from "@playwright/test";
import {
  aimCannon,
  defineEpisode,
  demoClick,
  demoOrbit,
  selectAmmo,
  showIntroSplash,
  showOutroSplash,
  solveBallisticAim,
  waitForGameReady,
  waitForShotSettled,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Welcome to Angry Cannons — a three-D voxel artillery game where every single block, including the ground, obeys real structural physics.",
  stress:
    "Toggle the Stress heatmap at any time to inspect live compressive load paths and cantilever strain across the fortress.",
  firstShot:
    "Line up pitch, yaw, and power on the timber frame, select an iron cannonball, and fire into the support beams.",
  powderKeg:
    "When a bullseye still stands, load a Powder Keg for a wide, material-occluded shockwave that brings the rest of the range down.",
  victory:
    "Clearing every bullseye awards up to three stars based on shots saved — and you can replay or advance straight to the next stage.",
  closing:
    "Next up, we unleash the full cartoon arsenal and its mid-air special abilities.",
} as const;

defineEpisode(
  test,
  {
    slug: "01-cannon-basics",
    title: "Episode 1 — Cannon Basics & Structural Collapse",
    testTitle: "Episode 1: Cannon basics, stress heatmap, and structural collapse",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 1",
      title: "Cannon Basics & Structural Collapse",
      subtitle:
        "Aim the 3D artillery, inspect live load paths, and topple Timber Range.",
      commands: ["Pitch / Yaw / Power", "Stress Heatmap", "FIRE (Space)", "Reset (R)"],
    });

    await page.goto(appUrl);
    await waitForGameReady(page);

    await expect(page.locator("#hud-targets")).toContainText("/ 2");

    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoOrbit(page, -90, 20, paced);
    });
    await demo.capture(
      page,
      "opening",
      "Timber Range opening view with the chunky cartoon cannon, parabolic aim controls, and destructible voxel fortress.",
    );

    // Toggle structural stress heatmap on, capture, then off
    await narrator.speakDuring(page, NARRATION.stress, async () => {
      await demoClick(page, page.locator("#btn-stress"), paced, 400);
      await expect(page.locator("#btn-stress")).toHaveClass(/btn-accent/);
      if (paced) await page.waitForTimeout(900);
    });
    await demo.capture(
      page,
      "stress-heatmap",
      "Live structural stress heatmap visualizing compressive load paths and cantilever strain across the timber structure.",
    );
    await demoClick(page, page.locator("#btn-stress"), paced, 250);
    await demoClick(page, page.locator("#btn-cam"), paced, 250);

    // First shot: Iron Ball aimed directly at the first target / timber frame
    await narrator.speakDuring(page, NARRATION.firstShot, async () => {
      await selectAmmo(page, "IRON", paced);
      const aim1 = await solveBallisticAim(page, { targetIndex: 0 });
      await aimCannon(page, aim1, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    });

    const scoreAfterFirst = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.score ?? 0,
    );
    expect(scoreAfterFirst).toBeGreaterThan(0);

    await demo.capture(
      page,
      "first-impact",
      "Timber beams splinter and collapse under the kinetic punch of an Iron Ball.",
    );

    // Second shot: Powder Keg (BOOM) aimed at any remaining bullseye target
    const remaining = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.getRemainingTargets?.() ?? 0,
    );
    if (remaining > 0) {
      await narrator.speakDuring(page, NARRATION.powderKeg, async () => {
        await selectAmmo(page, "BOOM", paced);
        const aim2 = await solveBallisticAim(page, {});
        await aimCannon(page, aim2, paced);
        await demoClick(page, page.locator("#btn-fire"), paced, 150);
        await waitForShotSettled(page, paced);
      });
    } else {
      await narrator.say(page, NARRATION.powderKeg);
    }

    // If a target somehow survived, finish with one more targeted iron shot so victory shows cleanly
    const stillAlive = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.getRemainingTargets?.() ?? 0,
    );
    if (stillAlive > 0) {
      const aim3 = await solveBallisticAim(page, {});
      await aimCannon(page, aim3, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    }

    await demo.capture(
      page,
      "range-cleared",
      "After the Powder Keg shockwave, debris settles and the score, combo, and target counters update in real time.",
    );

    await narrator.say(page, NARRATION.victory);
    const overlayOpen = await page
      .locator("#result-overlay")
      .evaluate((el) => el.classList.contains("open"));
    if (overlayOpen) {
      await demoClick(page, page.locator("#btn-retry-level"), paced, 300);
    } else {
      await demoClick(page, page.locator("#btn-reset"), paced, 300);
    }

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
