/**
 * Practice archery bullseye targets (standing, hanging, armored).
 */
export const TARGET_KINDS = Object.freeze({
  stand: Object.freeze({
    kind: 'stand',
    label: 'Bullseye Stand',
    hp: 35,
    radius: 0.62,
    score: 1000,
  }),
  hanging: Object.freeze({
    kind: 'hanging',
    label: 'Hanging Bullseye',
    hp: 30,
    radius: 0.62,
    score: 1150,
  }),
  armored: Object.freeze({
    kind: 'armored',
    label: 'Armored Bullseye',
    hp: 95,
    radius: 0.68,
    score: 1500,
  }),
});

export function createTarget(spec, index) {
  const def = TARGET_KINDS[spec.kind] || TARGET_KINDS.stand;
  return {
    id: index + 1,
    kind: def.kind,
    pos: { x: spec.pos[0] + 0.5, y: spec.pos[1] + 0.5, z: spec.pos[2] + 0.5 },
    gridPos: [spec.pos[0] | 0, spec.pos[1] | 0, spec.pos[2] | 0],
    vel: { x: 0, y: 0, z: 0 },
    hp: def.hp,
    maxHp: def.hp,
    radius: def.radius,
    score: def.score,
    alive: true,
    falling: false,
    fallDistance: 0,
    wobble: 0,
    killReason: null,
  };
}
