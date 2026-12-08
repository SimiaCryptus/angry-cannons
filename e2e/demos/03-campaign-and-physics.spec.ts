import { test, expect } from "@playwright/test";
import {
  aimCannon,
  defineEpisode,
  demoClick,
  demoOrbit,
  demoSelect,
  selectAmmo,
  showIntroSplash,
  showOutroSplash,
  solveBallisticAim,
  waitForGameReady,
  waitForShotSettled,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "The twelve-stage campaign spans four architectural archetypes — fortresses, towers, bridges, and bunkers — each combining distinct voxel materials.",
  sandBerm:
    "On Sand Berm Bastion, a Powder Keg carves a crater straight into the granular sand berm, sending dunes avalanching at forty-five degrees.",
  concreteTowers:
    "Twin Concrete Stacks pairs heavy, brittle concrete slabs with timber supports. Undermine a base column and watch the upper floors detach and crush everything below.",
  grandFortress:
    "By stage twelve, Grand Acme Fortress adds a fierce headwind and layered steel-and-concrete walls that demand full ballistic compensation.",
  closing:
    "Nothing in the range is invincible. In our final episode, we open the three-D Worldbuilder, ThemeCAD palettes, and Tartlet adaptive synth.",
} as const;

defineEpisode(
  test,
  {
    slug: "03-campaign-and-physics",
    title: "Episode 3 — Campaign Archetypes & Material Physics",
    testTitle: "Episode 3: Sand avalanches, concrete collapses, and wind-compensated fortresses",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 3",
      title: "Campaign Archetypes & Material Physics",
      subtitle:
        "Blast sand berms, topple concrete towers, and brave crosswinds across 12 stages.",
      commands: ["Sand Avalanches", "Concrete Towers", "Steel Citadel", "Wind"],
    });

    await page.goto(appUrl);
    await waitForGameReady(page);

    // 1. Level 3: Sand Berm Bastion (index 2)
    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoSelect(page, page.locator("#level-select"), "2", paced, 350);
    });

    await narrator.speakDuring(page, NARRATION.sandBerm, async () => {
      await selectAmmo(page, "BOOM", paced);
      // Aim into the sand berm in front of the fortress
      const bermAim = await solveBallisticAim(page, {
        point: [22, 4, 8],
        minPitch: 20,
        maxPitch: 44,
      });
      await aimCannon(page, bermAim, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    });
    await demo.capture(
      page,
      "sand-berm-blast",
      "Level 3 — Sand Berm Bastion after a Powder Keg craters the granular sand barrier.",
    );

    // 2. Level 5: Twin Concrete Stacks (index 4)
    await narrator.speakDuring(page, NARRATION.concreteTowers, async () => {
      await demoSelect(page, page.locator("#level-select"), "4", paced, 350);
      await demoClick(page, page.locator("#btn-stress"), paced, 250);
      await selectAmmo(page, "BOOM", paced);
      const baseAim = await solveBallisticAim(page, {
        targetIndex: 0,
        yOffset: -2,
        minPitch: 18,
        maxPitch: 42,
      });
      await aimCannon(page, baseAim, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    });
    await demo.capture(
      page,
      "concrete-collapse",
      "Level 5 — Twin Concrete Stacks with live stress visualization showing detached slabs toppling.",
    );
    await demoClick(page, page.locator("#btn-stress"), paced, 200);

    // 3. Level 12: Grand Acme Fortress (index 11)
    await narrator.speakDuring(page, NARRATION.grandFortress, async () => {
      await demoSelect(page, page.locator("#level-select"), "11", paced, 350);
      await expect(page.locator("#hud-wind")).not.toHaveText("Calm");
      await demoOrbit(page, -110, 15, paced);
      await selectAmmo(page, "DRILL", paced);
      const citadelAim = await solveBallisticAim(page, { targetIndex: 0 });
      await aimCannon(page, citadelAim, paced);
      await demoClick(page, page.locator("#btn-fire"), paced, 150);
      await waitForShotSettled(page, paced);
    });

    const citadelScore = await page.evaluate(
      () => (window as any).__angryCannons?.getSim?.()?.score ?? 0,
    );
    expect(citadelScore).toBeGreaterThan(0);

    await demo.capture(
      page,
      "grand-acme-fortress",
      "Level 12 — Grand Acme Fortress under headwind conditions after a wind-compensated Bunker Drill strike.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
