import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createDemoHarness,
  createThreeVendorConfig,
  demoClick,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange as kitDemoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");

const threeVendor = createThreeVendorConfig(
  E2E_ROOT,
  "https://unpkg.com/three@0.160.0/",
);

export const harness = createDemoHarness({
  projectName: "Angry Cannons",
  brandLabel: "Angry Cannons · 3D Voxel Artillery",
  repoRoot: REPO_ROOT,
  repoUrl: "https://games.cognotik.com/games/angry-cannons/",
  installCmd: "npx serve games/angry-cannons",
  tokensCssPath: path.join(REPO_ROOT, "tokens.css"),
  defaultTheme: "mainMenu",
  server: {
    vendorMounts: threeVendor.vendorMounts,
    htmlRewrites: [
      ...threeVendor.htmlRewrites,
      // Rewriting the importmap CDN prefix changes its SHA-256 hash; relax inline CSP for local demo serving only.
      {
        from: "'sha256-lptZYk4dz6PAHznY3GQsnQ4sXJ/9pioWhAeOv8ViXzI='",
        to: "'unsafe-inline'",
      },
    ],
  },
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

// --- Game-specific helpers below ---

export interface AimSolution {
  yaw: number;
  pitch: number;
  power: number;
  target: [number, number, number];
}

/** Smoothly sets a range slider input by CSS selector and dispatches input/change events. */
export async function demoSetRange(
  page: Page,
  selector: string,
  value: number,
  paced: boolean,
  postDelayMs = 280,
): Promise<void> {
  await kitDemoSetRange(page, page.locator(selector), value, paced, postDelayMs);
}

/** Wait until Three.js, the voxel world, and HUD are fully initialized and rendered. */
export async function waitForGameReady(page: Page): Promise<void> {
  await page.locator("#game-canvas").waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForFunction(
    () => {
      const app = (window as any).__angryCannons;
      const sim = app?.getSim?.();
      return Boolean(sim && sim.world && sim.targets && app.renderer?.camera);
    },
    { timeout: 20_000 },
  );
  const welcomePlay = page.locator("#welcome-overlay.open #btn-welcome-play");
  if (await welcomePlay.isVisible().catch(() => false)) {
    await welcomePlay.click();
    await page.locator("#welcome-overlay.open").waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
  }
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Solves a deterministic ballistic (yaw, pitch, power) firing solution to hit
 * either an alive target (by index), the first alive target, or an explicit
 * world coordinate [x, y, z], accounting for gravity and wind.
 */
export async function solveBallisticAim(
  page: Page,
  options: {
    targetIndex?: number;
    point?: [number, number, number];
    yOffset?: number;
    minPitch?: number;
    maxPitch?: number;
  } = {},
): Promise<AimSolution> {
  return page.evaluate((opts) => {
    const app = (window as any).__angryCannons;
    const sim = app.getSim();
    const c = sim.cannon;

    let tx: number;
    let ty: number;
    let tz: number;

    if (opts.point) {
      [tx, ty, tz] = opts.point;
    } else {
      const alive = sim.targets.filter((t: any) => t.alive);
      const chosen =
        opts.targetIndex !== undefined
          ? sim.targets[opts.targetIndex] || alive[0] || sim.targets[0]
          : alive[0] || sim.targets[0];
      tx = chosen ? chosen.pos.x : sim.world.w * 0.65;
      ty = (chosen ? chosen.pos.y : 6) + (opts.yOffset ?? 0);
      tz = chosen ? chosen.pos.z : sim.world.d * 0.5;
    }

    const dx = tx - c.pos.x;
    const dz = tz - c.pos.z;
    const rawYaw = (Math.atan2(dz, Math.max(1, dx)) * 180) / Math.PI;
    const yaw = Math.max(-55, Math.min(55, Math.round(rawYaw)));

    const minPitch = opts.minPitch ?? 16;
    const maxPitch = opts.maxPitch ?? 62;
    const maxPower = Math.round(c.maxPower || 38);
    const windX = (sim.wind?.[0] || 0) * 0.25;
    const windZ = (sim.wind?.[1] || 0) * 0.25;
    const GRAVITY = -22.0;

    let bestDist = Infinity;
    let bestPitch = 32;
    let bestPower = 26;

    const yawRad = (yaw * Math.PI) / 180;
    for (let pitch = minPitch; pitch <= maxPitch; pitch += 2) {
      const pitchRad = (pitch * Math.PI) / 180;
      for (let power = 14; power <= maxPower; power += 1) {
        const horiz = Math.cos(pitchRad) * power;
        let vx = Math.cos(yawRad) * horiz;
        let vy = Math.sin(pitchRad) * power;
        let vz = Math.sin(yawRad) * horiz;
        const len = Math.hypot(vx, vy, vz) || 1;
        let x = c.pos.x + (vx / len) * 1.4;
        let y = c.pos.y + 0.65 + (vy / len) * 1.4;
        let z = c.pos.z + (vz / len) * 1.4;

        const dt = 0.035;
        for (let step = 0; step < 120; step++) {
          vx += windX * dt;
          vz += windZ * dt;
          vy += GRAVITY * dt;
          x += vx * dt;
          y += vy * dt;
          z += vz * dt;
          const dist = Math.hypot(x - tx, y - ty, z - tz);
          if (dist < bestDist) {
            bestDist = dist;
            bestPitch = pitch;
            bestPower = power;
          }
          if (y < 0 || x > sim.world.w + 4) break;
        }
      }
    }

    return {
      yaw,
      pitch: bestPitch,
      power: bestPower,
      target: [tx, ty, tz] as [number, number, number],
    };
  }, options);
}

/** Smoothly sets cannon pitch, yaw, and power via the HUD sliders. */
export async function aimCannon(
  page: Page,
  aim: { yaw: number; pitch: number; power: number },
  paced: boolean,
): Promise<void> {
  await demoSetRange(page, "#aim-pitch", aim.pitch, paced, 200);
  await demoSetRange(page, "#aim-yaw", aim.yaw, paced, 200);
  await demoSetRange(page, "#aim-power", aim.power, paced, 240);
}

/** Clicks an ammo chip by its short label (e.g. "IRON", "SPLIT", "ANVIL", "BOOM", "DRILL", "BOING"). */
export async function selectAmmo(
  page: Page,
  shortLabel: string,
  paced: boolean,
): Promise<void> {
  const chip = page
    .locator("#ammo-bar .ammo-chip", { hasText: shortLabel })
    .first();
  if ((await chip.count()) > 0) {
    await demoClick(page, chip, paced, 280);
  }
}

/**
 * Waits until active projectiles and falling clusters settle (or the level ends).
 * In fast mode (`paced === false`), steps the simulation in headless batches so
 * CI runs complete quickly without waiting for real-time animations.
 */
export async function waitForShotSettled(
  page: Page,
  paced: boolean,
  maxWaitMs = 9_000,
): Promise<void> {
  if (!paced) {
    await page.evaluate(() => {
      const app = (window as any).__angryCannons;
      const sim = app?.getSim?.();
      if (!sim) return;
      for (let i = 0; i < 420; i++) {
        const events = sim.step(1 / 60);
        if (events.length > 0) app.renderer.handleSimEvents(events);
        if (
          sim.status !== "playing" ||
          (sim.projectiles.length === 0 && sim.clusters.length === 0 && i > 20)
        ) {
          break;
        }
      }
    });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    return;
  }

  // Recorded mode: let the real-time physics & explosions play out visibly
  await page.waitForTimeout(700);
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const settled = await page.evaluate(() => {
      const sim = (window as any).__angryCannons?.getSim?.();
      if (!sim) return true;
      return (
        sim.status !== "playing" ||
        (sim.projectiles.length === 0 && sim.clusters.length === 0)
      );
    });
    if (settled) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(450);
}

/**
 * Fires the cannon and activates its mid-air SPECIAL once the shell reaches
 * `triggerFraction` of the horizontal distance to `targetX` (or after a short flight).
 */
export async function fireAndTriggerSpecial(
  page: Page,
  paced: boolean,
  targetX: number,
  triggerFraction = 0.65,
): Promise<void> {
  await demoClick(page, page.locator("#btn-fire"), paced, 100);

  if (!paced) {
    await page.evaluate(
      ({ tx, frac }) => {
        const app = (window as any).__angryCannons;
        const sim = app?.getSim?.();
        if (!sim) return;
        const startX = sim.cannon.pos.x;
        const triggerX = startX + (tx - startX) * frac;
        for (let i = 0; i < 180; i++) {
          const events = sim.step(1 / 60);
          if (events.length > 0) app.renderer.handleSimEvents(events);
          const p = sim.projectiles[0];
          if (!p || !p.alive) break;
          if (!p.specialUsed && p.def.special && p.pos.x >= triggerX) {
            sim.triggerSpecial();
            break;
          }
        }
      },
      { tx: targetX, frac: triggerFraction },
    );
    return;
  }

  // Recorded mode: wait until projectile approaches triggerX, then trigger SPECIAL
  const start = Date.now();
  while (Date.now() - start < 3_000) {
    const ready = await page.evaluate(
      ({ tx, frac }) => {
        const sim = (window as any).__angryCannons?.getSim?.();
        const p = sim?.projectiles?.[0];
        if (!p || !p.alive) return "done";
        const triggerX = sim.cannon.pos.x + (tx - sim.cannon.pos.x) * frac;
        if (p.pos.x >= triggerX) return "trigger";
        return "wait";
      },
      { tx: targetX, frac: triggerFraction },
    );
    if (ready === "done") break;
    if (ready === "trigger") {
      await demoPressKey(page, "Space", paced, 120);
      break;
    }
    await page.waitForTimeout(40);
  }
}

/** Smoothly orbits the 3D camera around the voxel range by dragging the canvas. */
export async function demoOrbit(
  page: Page,
  dx: number,
  dy: number,
  paced: boolean,
): Promise<void> {
  const canvas = page.locator("#game-canvas");
  const box = await canvas.boundingBox();
  if (!box) return;
  const sx = Math.round(box.x + box.width * 0.52);
  const sy = Math.round(box.y + box.height * 0.45);
  const steps = paced ? 20 : 4;

  await page.mouse.move(sx, sy);
  if (paced) {
    await page.evaluate(
      ([x, y]) => (window as any).__demoCursorMove?.(x, y),
      [sx, sy],
    );
    await page.waitForTimeout(150);
  }
  await page.mouse.down({ button: "left" });
  for (let i = 1; i <= steps; i++) {
    const nx = Math.round(sx + (dx * i) / steps);
    const ny = Math.round(sy + (dy * i) / steps);
    await page.mouse.move(nx, ny);
    if (paced) {
      await page.evaluate(
        ([x, y]) => (window as any).__demoCursorMove?.(x, y),
        [nx, ny],
      );
      await page.waitForTimeout(22);
    }
  }
  await page.mouse.up({ button: "left" });
  if (paced) await page.waitForTimeout(280);
}

/**
 * Finds a visible, raycast-pickable voxel on the fortress so the 3D Worldbuilder
 * can paint or place objects cleanly at real screen coordinates.
 */
export async function findEditableFortressPoint(
  page: Page,
): Promise<{ x: number; y: number } | null> {
  return page.evaluate(() => {
    const app = (window as any).__angryCannons;
    const sim = app?.getSim?.();
    const renderer = app?.renderer;
    if (!sim || !renderer?.camera) return null;

    const canvas = renderer.canvas as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    // Scan a grid in the middle-right area (clear of the right-side editor panel)
    for (let rx = 0.56; rx >= 0.34; rx -= 0.04) {
      for (let ry = 0.44; ry <= 0.66; ry += 0.04) {
        const sx = Math.round(rect.left + rect.width * rx);
        const sy = Math.round(rect.top + rect.height * ry);
        const hit = renderer.raycastVoxel(sx, sy);
        if (hit && hit.hitCell[1] >= 2) {
          return { x: sx, y: sy };
        }
      }
    }
    return {
      x: Math.round(rect.left + rect.width * 0.48),
      y: Math.round(rect.top + rect.height * 0.54),
    };
  });
}
