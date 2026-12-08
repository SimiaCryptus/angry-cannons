import { test, expect } from "@playwright/test";
import {
  aimCannon,
  defineEpisode,
  demoClick,
  demoOrbit,
  demoSelect,
  fireAndTriggerSpecial,
  selectAmmo,
  showIntroSplash,
  showOutroSplash,
  solveBallisticAim,
  waitForGameReady,
  waitForShotSettled,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Angry Cannons packs six distinct cartoon shells, most with a mid-air special ability you trigger by pressing Space in flight.",
  split:
    "Load the Cluster Shot on Timber Trestle, arc it over the bridge deck, and tap Space mid-air to burst into four mini-cannonballs.",
  anvil:
    "Next, the Cartoon Anvil halts all forward momentum on cue and slams straight down with crushing vertical weight.",
  drill:
    "On the Steel Viaduct, standard balls glance off steel piers — so switch to the Bunker Drill to bore straight through armor.",
  closing:
    "Every shell rewards timing and structural intuition. Next, we tour the twelve-stage campaign and material physics.",
} as const;

defineEpisode(
  test,
  {
    slug: "02-cartoon-ordnance",
    title: "Episode 2 — Cartoon Ordnance & Mid-Air Specials",
    testTitle: "Episode 2: Cluster Shot, Cartoon Anvil, and Bunker Drill specials",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 2",
      title: "Cartoon Ordnance & Mid-Air Specials",
      subtitle:
        "Unleash Cluster Shots, Cartoon Anvils, and armor-piercing Bunker Drills.",
      commands: ["SPLIT", "ANVIL", "DRILL", "SPECIAL (Space)"],
    });

    await page.goto(appUrl);
    await waitForGameReady(page);

    // Load Level 4: Timber Trestle (index 3) — has anvil, split, boing, boom, iron, iron
    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoSelect(page, page.locator("#level-select"), "3", paced, 350);
      await expect(page.locator("#hud-targets")).toContainText("/ 4");
      await demoOrbit(page, 65, 10, paced);
    });
    await demo.capture(
      page,
      "timber-trestle",
      "Level 4 — Timber Trestle with a multi-span wooden bridge and four bullseye targets.",
    );

    // 1. Cluster Shot (SPLIT) mid-air burst
    await narrator.speakDuring(page, NARRATION.split, async () => {
      await selectAmmo(page, "SPLIT", paced);
      const aimSplit = await solveBallisticAim(page, {
        targetIndex: 0,
        yOffset: 4,
        minPitch: 34,
      });
      await aimCannon(page, aimSplit, paced);
      await fireAndTriggerSpecial(page, paced, aimSplit.target[0], 0.62);
      await waitForShotSettled(page, paced);
    });
    await demo.capture(
      page,
      "cluster-split",
      "Cluster Shot splits mid-flight into four spread mini-cannonballs across the timber bridge.",
    );

    // 2. Cartoon Anvil (ANVIL) vertical drop
    const stillPlaying = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.status === "playing",
    );
    if (!stillPlaying) {
      await demoClick(page, page.locator("#btn-retry-level"), paced, 250);
    }
    await narrator.speakDuring(page, NARRATION.anvil, async () => {
      await selectAmmo(page, "ANVIL", paced);
      const aimAnvil = await solveBallisticAim(page, {
        yOffset: 6,
        minPitch: 38,
      });
      await aimCannon(page, aimAnvil, paced);
      await fireAndTriggerSpecial(page, paced, aimAnvil.target[0], 0.88);
      await waitForShotSettled(page, paced);
    });
    await demo.capture(
      page,
      "anvil-slam",
      "The Cartoon Anvil halts horizontal velocity above the target and slams straight down through the deck.",
    );

    // 3. Switch to Level 8: Steel Viaduct (index 7) — has drill, anvil, boing, boom, iron, iron
    await narrator.speakDuring(page, NARRATION.drill, async () => {
      await demoSelect(page, page.locator("#level-select"), "7", paced, 350);
      await selectAmmo(page, "DRILL", paced);
      const aimDrill = await solveBallisticAim(page, {
        targetIndex: 0,
        minPitch: 18,
        maxPitch: 42,
      });
      await aimCannon(page, aimDrill, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    });

    const viaductScore = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.score ?? 0,
    );
    expect(viaductScore).toBeGreaterThan(0);

    await demo.capture(
      page,
      "bunker-drill",
      "Level 8 — Steel Viaduct pierced by a high-velocity Bunker Drill shell.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
