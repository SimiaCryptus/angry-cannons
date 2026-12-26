import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "16000", 10) || 16_000,
);

const NARRATION = {
  intro:
    "Welcome to the Angry Cannons difficulty calibration report. A fair Playwright artillery bot aims using only visible target positions, HUD sliders, human reaction latency, and aim jitter.",
  grade3:
    "At Grade 3, a full trajectory arc, bonus shells, stronger blasts, and calm winds give an average player comfortable margin to demolish the fortress.",
  normal:
    "At Grade 10 Normal, standard wind, target durability, and partial trajectory preview establish the canonical artillery baseline.",
  insane:
    "At Insane difficulty, no trajectory preview, heavier winds, tougher targets, and tighter ammo demand crisp ballistics.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface CannonVisibleState {
  cannon: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    power: number;
    maxPower: number;
  } | null;
  wind: [number, number];
  targets: Array<{ x: number; y: number; z: number; hp: number; maxHp: number }>;
  activeAmmo: string | null;
  ammoLeft: number;
  inFlight: boolean;
  trajectorySteps: number;
}

/**
 * Estimates a ballistic (yaw, pitch, power) solution purely from visible cannon,
 * target, and wind state, then perturbs it with human aim jitter inversely scaled
 * by the visible trajectory preview aid (`trajectorySteps`).
 */
function estimateFairShot(
  visible: CannonVisibleState,
  jitter: number,
  rng: () => number,
): { yaw: number; pitch: number; power: number } {
  const c = visible.cannon!;
  const target = visible.targets[0];
  const dx = target.x - c.x;
  const dy = target.y - (c.y + 0.65);
  const dz = target.z - c.z;
  const rawYaw = (Math.atan2(dz, Math.max(1, dx)) * 180) / Math.PI;

  const horizDist = Math.hypot(dx, dz);
  const g = 22.0;
  const maxPower = Math.round(c.maxPower || 38);
  const basePitch = Math.max(18, Math.min(54, Math.round(30 + (dy / Math.max(6, horizDist)) * 28)));
  const pitchRad = (basePitch * Math.PI) / 180;
  const cosP = Math.cos(pitchRad);
  const tanP = Math.tan(pitchRad);
  const denom = Math.max(0.5, 2 * cosP * cosP * (horizDist * tanP - dy));
  let idealPower = Math.sqrt((g * horizDist * horizDist) / denom);
  if (!Number.isFinite(idealPower)) idealPower = 24;

  // Mild wind compensation (imperfect, proportional to trajectory preview availability)
  const previewHelp = Math.max(0, Math.min(1, visible.trajectorySteps / 40));
  const windComp = 0.35 + previewHelp * 0.55;
  const windX = (visible.wind[0] || 0) * 0.25;
  const windZ = (visible.wind[1] || 0) * 0.25;
  const flightT = horizDist / Math.max(8, idealPower * cosP);
  const adjYaw = rawYaw - ((windZ * flightT * 1.4) / Math.max(4, horizDist)) * (180 / Math.PI) * windComp;
  const adjPower = idealPower - windX * flightT * 0.45 * windComp;

  // Less trajectory preview -> larger human aim estimation jitter
  const aidMultiplier = 0.45 + (1 - previewHelp) * 1.25;
  const yawErr = (rng() - 0.5) * 2 * 5.5 * jitter * aidMultiplier;
  const pitchErr = (rng() - 0.5) * 2 * 6.5 * jitter * aidMultiplier;
  const powerErr = (rng() - 0.5) * 2 * 5.0 * jitter * aidMultiplier;

  return {
    yaw: Math.max(-55, Math.min(55, Math.round(adjYaw + yawErr))),
    pitch: Math.max(8, Math.min(72, Math.round(basePitch + pitchErr))),
    power: Math.max(10, Math.min(maxPower, Math.round(adjPower + powerErr))),
  };
}

async function setSliderValue(page: Page, selector: string, value: number): Promise<void> {
  const loc = page.locator(selector);
  if ((await loc.count()) === 0) return;
  await loc.evaluate((el, val) => {
    const input = el as HTMLInputElement;
    input.value = String(val);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/**
 * Fair human-like Angry Cannons player:
 * - Reads ONLY visible cannon/wind/target state via window.__cognotikPlaytest.
 * - Waits human reaction latency before adjusting HUD sliders & clicking #btn-fire.
 * - Adds deterministic aim jitter scaled by SKILL_PROFILES[skill].jitter & preview length.
 */
async function runCannonTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1, level: 0 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean((window as any).__cognotikPlaytest), { timeout: 20_000 });
  await page.waitForFunction(
    () => Boolean((window as any).__cognotikPlaytest?.getVisibleState?.()?.cannon),
    { timeout: 20_000 },
  );

  // Dismiss welcome overlay if open
  const welcomePlay = page.locator("#welcome-overlay.open #btn-welcome-play");
  if (await welcomePlay.isVisible().catch(() => false)) {
    await welcomePlay.click().catch(() => {});
  }
  await page.waitForTimeout(160);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let lastFireAt = 0;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as CannonVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    const now = Date.now();
    if (
      snap.phase === "playing" &&
      !snap.visible.inFlight &&
      snap.visible.cannon &&
      snap.visible.targets.length > 0 &&
      snap.visible.ammoLeft > 0 &&
      now - lastFireAt >= Math.max(profile.reactionMs + 250, 500)
    ) {
      const aim = estimateFairShot(snap.visible, profile.jitter, rng);
      await setSliderValue(page, "#aim-yaw", aim.yaw);
      await setSliderValue(page, "#aim-pitch", aim.pitch);
      await setSliderValue(page, "#aim-power", aim.power);
      await page.waitForTimeout(Math.min(180, Math.round(profile.reactionMs * 0.5)));
      const fireBtn = page.locator("#btn-fire");
      if (await fireBtn.isVisible().catch(() => false)) {
        await fireBtn.click().catch(() => {});
      } else {
        await page.keyboard.press("Space");
      }
      lastFireAt = Date.now();
    }

    if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3000, maxMs * 0.45)) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.metrics.moves}:${snap.visible.targets.length}:${snap.visible.inFlight ? 1 : 0}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }

    await page.waitForTimeout(90);
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "angry-cannons",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "L0",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Angry Cannons — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Angry Cannons — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Angry Cannons — Difficulty Playtest & Calibration Report",
      projectName: "Angry Cannons",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Angry Cannons",
        subtitle: "Fair Simulated Artillery Bot · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runCannonTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot artillery volley at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runCannonTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "angry-cannons",
        gameTitle: "Angry Cannons",
        archetype: "Real-Time Arcade / Physics",
        scoringMode: "endless-score",
        notes: [
          `Fair HUD-driven artillery bot (average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction latency, ${Math.round(SKILL_PROFILES.average.jitter * 100)}% base aim jitter scaled by trajectory preview length).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
