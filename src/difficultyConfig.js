/**
 * Angry Cannons — 11-Level Difficulty Calibration Config
 * Maps the canonical Cognotik scale (`grade-3`..`grade-10` [Normal], `hard`, `very-hard`, `insane`)
 * onto Angry Cannons' artillery ballistics, trajectory aids, ammo allowance, wind, and durability.
 *
 * Baseline anchor: `grade-10` (Grade 10 / Normal) reproduces the exact original game defaults:
 *   trajectorySteps = 22, damageScale = 1.0, blastRadiusScale = 1.0,
 *   targetHpScale = 1.0, windScale = 1.0, ammoDelta = 0, scoreMultiplier = 1.0.
 */
import {
  describeDifficulty,
  interpolateDifficulty,
  pickDifficultyTier,
} from './difficultySync.js';

const TRAJECTORY_STEPS_BY_TIER = Object.freeze({
  'grade-3': 40, // Full arc preview all the way across the range
  'grade-4': 37,
  'grade-5': 34,
  'grade-6': 31,
  'grade-7': 29,
  'grade-8': 26,
  'grade-9': 24,
  'grade-10': 22, // Normal baseline
  hard: 14,
  'very-hard': 8,
  insane: 0, // Pure artillery skill — no preview dots
});

const AMMO_DELTA_BY_TIER = Object.freeze({
  'grade-3': 4,
  'grade-4': 3,
  'grade-5': 3,
  'grade-6': 2,
  'grade-7': 2,
  'grade-8': 1,
  'grade-9': 1,
  'grade-10': 0, // Normal baseline
  hard: 0,
  'very-hard': -1,
  insane: -2,
});

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Returns the complete, monotonic difficulty calibration config for any canonical ID or alias.
 *
 * @param {string|number|object} [levelOrId='grade-10']
 */
export function getDifficultyConfig(levelOrId = 'grade-10') {
  const info = describeDifficulty(levelOrId);
  const id = info.id;

  const trajectorySteps = pickDifficultyTier(TRAJECTORY_STEPS_BY_TIER, id);
  const ammoDelta = pickDifficultyTier(AMMO_DELTA_BY_TIER, id);
  const damageScale = round2(interpolateDifficulty(1.45, 1.0, 0.72, id));
  const blastRadiusScale = round2(interpolateDifficulty(1.3, 1.0, 0.8, id));
  const targetHpScale = round2(interpolateDifficulty(0.65, 1.0, 1.35, id));
  const windScale = round2(interpolateDifficulty(0.0, 1.0, 1.75, id));
  const scoreMultiplier = round2(interpolateDifficulty(0.75, 1.0, 1.5, id));

  return Object.freeze({
    id: info.id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    tier: info.tier,
    trajectorySteps,
    ammoDelta,
    damageScale,
    blastRadiusScale,
    targetHpScale,
    windScale,
    scoreMultiplier,
  });
}
