// ThemeCAD theme module for Angry Cannons — open in https://pcad.cognotik.com/
// Solve strictly via: npm run solve:theme
export default {
  project: 'Angry Cannons',

  output: {
    css: 'tokens.css',
    manifest: 'themes.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `# Angry Cannons — perceptual OKLab color system
# 8 Canonical Core Cognotik themes + 2 Looney-Tunes Tier C themes
# 14 Core UI Tokens + vibrant 3D voxel material & gameplay feedback tokens.
space oklab
units none deg
gamut srgb

var canvasL    = 0.20  locked
var canvasC    = 0.030 locked
var canvasH    = 258   locked
var brandL     = 0.82  locked
var brandC     = 0.15  locked
var brandH     = 56    locked
var stepL      = 0.055 locked
var hoverStep  = -0.06 locked
var textL      = 0.94  locked
var mutedL     = 0.78  locked
var borderL    = 0.56  locked
var accentC    = 0.15  locked
var onBrandL   = 0.16  locked
var onAccentL  = 0.16  locked
var statusL    = 0.78  locked
var focalL     = 0.84  locked

# orientation references (not exported)
point readingGray at oklch(88% 0.02 250)   orientation
point dangerRef   at oklch(78% 0.16 24)    orientation
point warningRef  at oklch(82% 0.15 80)    orientation
point successRef  at oklch(80% 0.15 148)   orientation

# 3D scene & voxel material anchors (per-theme vibrant OKLCH palettes)
point skyTop      at oklch(28% 0.08 264)   anchor
point skyHorizon  at oklch(52% 0.12 315)   anchor
point ground      at oklch(34% 0.07 152)   anchor
point matEarth    at oklch(52% 0.09 136)   anchor
point matSand     at oklch(82% 0.12 88)    anchor
point matWood     at oklch(66% 0.13 54)    anchor
point matConcrete at oklch(72% 0.04 248)   anchor
point matSteel    at oklch(58% 0.10 232)   anchor
point matTnt      at oklch(62% 0.18 26)    anchor
point targetRing  at oklch(62% 0.19 22)    anchor
point targetCore  at oklch(88% 0.14 96)    anchor
point blast       at oklch(82% 0.16 60)    anchor
point cannon      at oklch(84% 0.14 76)    anchor
point projectile  at oklch(84% 0.15 204)   anchor
point stressLow   at oklch(76% 0.14 148)   anchor
point stressHigh  at oklch(66% 0.18 24)    anchor

# primary UI tokens
point canvas      at oklch(20% 0.030 258)  derived
point brand       at oklch(82% 0.15 56)    derived

# 14 Core UI Tokens + onBrand (derived)
point surface1    at oklch(25.5% 0.030 266) derived
point surface2    at oklch(31% 0.030 274)  derived
point text        at oklch(94% 0.02 250)   derived
point textMuted   at oklch(78% 0.02 250)   derived
point border      at oklch(56% 0.08 56)    derived
point brandHover  at oklch(76% 0.15 56)    derived
point accent      at oklch(80% 0.15 221)   derived
point onAccent    at oklch(16% 0.015 221)  derived
point onBrand     at oklch(16% 0.015 56)   derived
point link        at oklch(82% 0.15 56)    derived
point success     at oklch(78% 0.15 148)   derived
point warning     at oklch(80% 0.14 80)    derived
point danger      at oklch(76% 0.15 24)    derived

# anchor targets
L canvas = canvasL weight 0.6
C canvas = canvasC weight 6
H canvas = canvasH weight 5
L brand  = brandL  weight 0.6
C brand  = brandC  weight 4
H brand  = brandH  weight 5

# strict sRGB gamut enforcement on all derived tokens
gamut canvas      <= 0 weight 30
gamut brand       <= 0 weight 30
gamut surface1    <= 0 weight 30
gamut surface2    <= 0 weight 30
gamut text        <= 0 weight 30
gamut textMuted   <= 0 weight 30
gamut border      <= 0 weight 30
gamut brandHover  <= 0 weight 30
gamut accent      <= 0 weight 30
gamut onAccent    <= 0 weight 30
gamut onBrand     <= 0 weight 30
gamut link        <= 0 weight 30
gamut success     <= 0 weight 30
gamut warning     <= 0 weight 30
gamut danger      <= 0 weight 30

# chromatic surface ramp
dL canvas surface1   = stepL weight 2.5
dL surface1 surface2 = stepL weight 2.5
distance canvas surface1   >= 0.04 weight 5
distance surface1 surface2 >= 0.04 weight 5
dH canvas surface1   = 8 weight 0.5
dH surface1 surface2 = 8 weight 0.5
lock C canvas surface1 surface2 weight 1.0

# reading family
lock H readingGray text textMuted
lock C readingGray text textMuted weight 1.5
L text      = textL  weight 0.3
L textMuted = mutedL weight 0.3
contrast text canvas        >= 7   weight 5
contrast text surface1      >= 5.5 weight 4
contrast text surface2      >= 4.5 weight 4
contrast textMuted canvas   >= 4.5 weight 4
contrast textMuted surface1 >= 4   weight 3
contrast textMuted surface2 >= 3.5 weight 3

# borders, brand, brandHover, link, accent
lock H brand border weight 1.2
C border = 0.08 weight 1.2
L border = borderL weight 0.3
contrast border canvas >= 3 weight 3

contrast brand canvas >= 4.5 weight 4
dL brand brandHover = hoverStep weight 2
lock H brand brandHover weight 2
lock C brand brandHover weight 0.8
contrast brandHover canvas >= 4 weight 3

lock H brand link
lock L brand link weight 0.5
lock C brand link weight 0.5
contrast link canvas   >= 4.5 weight 4
contrast link surface1 >= 4   weight 3

dH brand accent = 165 weight 2
lock L brand accent weight 0.4
C accent = accentC weight 2
contrast accent canvas >= 4.5 weight 4

# onBrand & onAccent foregrounds
lock H brand onBrand weight 0.4
C onBrand = 0.015 weight 1.0
L onBrand = onBrandL weight 0.3
contrast onBrand brand >= 4.5 weight 5

lock H accent onAccent weight 0.4
C onAccent = 0.015 weight 1.0
L onAccent = onAccentL weight 0.3
contrast onAccent accent >= 4.5 weight 5

# semantic status & focal tokens
lock H dangerRef danger
L danger = statusL weight 0.4
C danger = 0.15 weight 2
contrast danger canvas >= 4.5 weight 4

lock H warningRef warning
L warning = statusL weight 0.4
C warning = 0.14 weight 2
contrast warning canvas >= 4.5 weight 4

lock H successRef success
L success = statusL weight 0.4
C success = 0.14 weight 2
contrast success canvas >= 4.5 weight 4

# ---- 8 Canonical Core Themes + 2 Signature Tier C Themes ----------------

theme mainMenu {
  var canvasL   = 0.20
  var canvasC   = 0.030
  var canvasH   = 258
  var brandL    = 0.82
  var brandC    = 0.15
  var brandH    = 56
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.94
  var mutedL    = 0.78
  var borderL   = 0.56
  var accentC   = 0.15
  var onBrandL  = 0.16
  var onAccentL = 0.16
  var statusL   = 0.78
  var focalL    = 0.84
  skyTop      at oklch(28% 0.08 264)
  skyHorizon  at oklch(52% 0.12 315)
  ground      at oklch(34% 0.07 152)
  matEarth    at oklch(52% 0.09 136)
  matSand     at oklch(82% 0.12 88)
  matWood     at oklch(66% 0.13 54)
  matConcrete at oklch(72% 0.04 248)
  matSteel    at oklch(58% 0.10 232)
  matTnt      at oklch(62% 0.18 26)
  targetRing  at oklch(62% 0.19 22)
  targetCore  at oklch(88% 0.14 96)
  blast       at oklch(82% 0.16 60)
  stressLow   at oklch(76% 0.14 148)
  stressHigh  at oklch(66% 0.18 24)
}

theme newGame {
  var canvasL   = 0.93
  var canvasC   = 0.020
  var canvasH   = 230
  var brandL    = 0.44
  var brandC    = 0.15
  var brandH    = 252
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.18
  var mutedL    = 0.40
  var borderL   = 0.48
  var accentC   = 0.14
  var onBrandL  = 0.96
  var onAccentL = 0.96
  var statusL   = 0.46
  var focalL    = 0.44
  skyTop      at oklch(72% 0.12 242)
  skyHorizon  at oklch(93% 0.05 90)
  ground      at oklch(66% 0.12 138)
  matEarth    at oklch(56% 0.10 132)
  matSand     at oklch(84% 0.12 86)
  matWood     at oklch(62% 0.14 52)
  matConcrete at oklch(76% 0.03 245)
  matSteel    at oklch(56% 0.09 235)
  matTnt      at oklch(58% 0.19 26)
  targetRing  at oklch(56% 0.20 22)
  targetCore  at oklch(86% 0.16 92)
  blast       at oklch(78% 0.17 58)
  stressLow   at oklch(62% 0.15 148)
  stressHigh  at oklch(56% 0.19 24)
  canvas      at oklch(93% 0.020 230)
  brand       at oklch(44% 0.15 252)
  readingGray at oklch(24% 0.02 245)
  surface1    at oklch(88% 0.020 238)
  surface2    at oklch(83% 0.020 246)
  text        at oklch(18% 0.02 245)
  textMuted   at oklch(40% 0.02 245)
  border      at oklch(48% 0.08 252)
  brandHover  at oklch(38% 0.15 252)
  accent      at oklch(45% 0.14 57)
  onAccent    at oklch(96% 0.015 57)
  onBrand     at oklch(96% 0.015 252)
  link        at oklch(44% 0.15 252)
  success     at oklch(46% 0.14 148)
  warning     at oklch(46% 0.14 80)
  danger      at oklch(46% 0.15 24)
  cannon      at oklch(42% 0.14 272)
  projectile  at oklch(44% 0.15 40)
}

theme hardcoreMode {
  var canvasL   = 0.12
  var canvasC   = 0.010
  var canvasH   = 260
  var brandL    = 0.90
  var brandC    = 0.16
  var brandH    = 96
  var stepL     = 0.06
  var hoverStep = -0.06
  var textL     = 0.98
  var mutedL    = 0.84
  var borderL   = 0.72
  var accentC   = 0.16
  var onBrandL  = 0.12
  var onAccentL = 0.12
  var statusL   = 0.84
  var focalL    = 0.90
  skyTop      at oklch(14% 0.02 260)
  skyHorizon  at oklch(24% 0.04 260)
  ground      at oklch(28% 0.05 140)
  matEarth    at oklch(46% 0.10 142)
  matSand     at oklch(88% 0.14 92)
  matWood     at oklch(72% 0.15 56)
  matConcrete at oklch(82% 0.02 250)
  matSteel    at oklch(68% 0.13 226)
  matTnt      at oklch(68% 0.21 26)
  targetRing  at oklch(66% 0.22 22)
  targetCore  at oklch(94% 0.16 98)
  blast       at oklch(88% 0.17 68)
  stressLow   at oklch(82% 0.16 146)
  stressHigh  at oklch(72% 0.20 24)
  canvas      at oklch(12% 0.010 260)
  brand       at oklch(90% 0.16 96)
  readingGray at oklch(95% 0.01 260)
  surface1    at oklch(18% 0.010 268)
  surface2    at oklch(24% 0.010 276)
  text        at oklch(98% 0.01 260)
  textMuted   at oklch(84% 0.01 260)
  border      at oklch(72% 0.08 96)
  brandHover  at oklch(84% 0.16 96)
  accent      at oklch(86% 0.16 261)
  onAccent    at oklch(12% 0.015 261)
  onBrand     at oklch(12% 0.015 96)
  link        at oklch(90% 0.16 96)
}

theme synthwave {
  var canvasL   = 0.19
  var canvasC   = 0.065
  var canvasH   = 302
  var brandL    = 0.76
  var brandC    = 0.18
  var brandH    = 338
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.95
  var mutedL    = 0.80
  var borderL   = 0.58
  var accentC   = 0.16
  var onBrandL  = 0.15
  var onAccentL = 0.15
  var statusL   = 0.80
  var focalL    = 0.84
  skyTop      at oklch(24% 0.12 292)
  skyHorizon  at oklch(56% 0.19 342)
  ground      at oklch(32% 0.11 285)
  matEarth    at oklch(42% 0.12 296)
  matSand     at oklch(82% 0.15 72)
  matWood     at oklch(68% 0.17 346)
  matConcrete at oklch(72% 0.07 270)
  matSteel    at oklch(64% 0.14 202)
  matTnt      at oklch(66% 0.21 24)
  targetRing  at oklch(68% 0.22 356)
  targetCore  at oklch(92% 0.15 96)
  blast       at oklch(84% 0.18 58)
  stressLow   at oklch(78% 0.16 164)
  stressHigh  at oklch(68% 0.20 18)
  canvas      at oklch(19% 0.065 302)
  brand       at oklch(76% 0.18 338)
  readingGray at oklch(92% 0.02 310)
  surface1    at oklch(24.5% 0.065 310)
  surface2    at oklch(30% 0.065 318)
  text        at oklch(95% 0.02 310)
  textMuted   at oklch(80% 0.02 310)
  border      at oklch(58% 0.08 338)
  brandHover  at oklch(70% 0.18 338)
  accent      at oklch(80% 0.16 143)
  onAccent    at oklch(15% 0.015 143)
  onBrand     at oklch(15% 0.015 338)
  link        at oklch(78% 0.18 338)
}

theme hydroZone {
  var canvasL   = 0.21
  var canvasC   = 0.055
  var canvasH   = 236
  var brandL    = 0.82
  var brandC    = 0.14
  var brandH    = 196
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.94
  var mutedL    = 0.78
  var borderL   = 0.58
  var accentC   = 0.15
  var onBrandL  = 0.16
  var onAccentL = 0.16
  var statusL   = 0.80
  var focalL    = 0.84
  skyTop      at oklch(30% 0.10 242)
  skyHorizon  at oklch(62% 0.13 198)
  ground      at oklch(38% 0.09 212)
  matEarth    at oklch(48% 0.10 192)
  matSand     at oklch(84% 0.12 88)
  matWood     at oklch(68% 0.14 54)
  matConcrete at oklch(76% 0.05 224)
  matSteel    at oklch(60% 0.12 246)
  matTnt      at oklch(64% 0.19 26)
  targetRing  at oklch(64% 0.20 22)
  targetCore  at oklch(90% 0.14 96)
  blast       at oklch(84% 0.16 62)
  stressLow   at oklch(78% 0.15 156)
  stressHigh  at oklch(68% 0.19 24)
  canvas      at oklch(21% 0.055 236)
  brand       at oklch(82% 0.14 196)
  readingGray at oklch(90% 0.02 225)
  surface1    at oklch(26.5% 0.055 244)
  surface2    at oklch(32% 0.055 252)
  text        at oklch(94% 0.02 225)
  textMuted   at oklch(78% 0.02 225)
  border      at oklch(58% 0.08 196)
  brandHover  at oklch(76% 0.14 196)
  accent      at oklch(80% 0.15 1)
  onAccent    at oklch(16% 0.015 1)
  onBrand     at oklch(16% 0.015 196)
  link        at oklch(82% 0.14 196)
}

theme jungleBiome {
  var canvasL   = 0.20
  var canvasC   = 0.050
  var canvasH   = 152
  var brandL    = 0.82
  var brandC    = 0.16
  var brandH    = 136
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.94
  var mutedL    = 0.78
  var borderL   = 0.56
  var accentC   = 0.15
  var onBrandL  = 0.16
  var onAccentL = 0.16
  var statusL   = 0.78
  var focalL    = 0.84
  skyTop      at oklch(32% 0.09 162)
  skyHorizon  at oklch(64% 0.14 126)
  ground      at oklch(36% 0.10 144)
  matEarth    at oklch(48% 0.12 138)
  matSand     at oklch(84% 0.13 92)
  matWood     at oklch(64% 0.14 48)
  matConcrete at oklch(72% 0.05 186)
  matSteel    at oklch(58% 0.10 218)
  matTnt      at oklch(64% 0.20 26)
  targetRing  at oklch(64% 0.20 20)
  targetCore  at oklch(90% 0.15 96)
  blast       at oklch(84% 0.17 64)
  stressLow   at oklch(78% 0.16 144)
  stressHigh  at oklch(66% 0.19 24)
  canvas      at oklch(20% 0.050 152)
  brand       at oklch(82% 0.16 136)
  readingGray at oklch(90% 0.02 145)
  surface1    at oklch(25.5% 0.050 160)
  surface2    at oklch(31% 0.050 168)
  text        at oklch(94% 0.02 145)
  textMuted   at oklch(78% 0.02 145)
  border      at oklch(56% 0.08 136)
  brandHover  at oklch(76% 0.16 136)
  accent      at oklch(78% 0.15 301)
  onAccent    at oklch(16% 0.015 301)
  onBrand     at oklch(16% 0.015 136)
  link        at oklch(82% 0.16 136)
}

theme questLog {
  var canvasL   = 0.92
  var canvasC   = 0.032
  var canvasH   = 74
  var brandL    = 0.45
  var brandC    = 0.14
  var brandH    = 36
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.20
  var mutedL    = 0.42
  var borderL   = 0.50
  var accentC   = 0.13
  var onBrandL  = 0.96
  var onAccentL = 0.96
  var statusL   = 0.46
  var focalL    = 0.44
  skyTop      at oklch(78% 0.09 78)
  skyHorizon  at oklch(93% 0.06 64)
  ground      at oklch(68% 0.10 68)
  matEarth    at oklch(58% 0.10 82)
  matSand     at oklch(84% 0.11 86)
  matWood     at oklch(60% 0.13 46)
  matConcrete at oklch(76% 0.04 72)
  matSteel    at oklch(56% 0.09 230)
  matTnt      at oklch(56% 0.19 26)
  targetRing  at oklch(56% 0.20 22)
  targetCore  at oklch(86% 0.15 92)
  blast       at oklch(78% 0.17 56)
  stressLow   at oklch(60% 0.14 148)
  stressHigh  at oklch(56% 0.18 24)
  canvas      at oklch(92% 0.032 74)
  brand       at oklch(45% 0.14 36)
  readingGray at oklch(25% 0.02 68)
  surface1    at oklch(87% 0.032 82)
  surface2    at oklch(82% 0.032 90)
  text        at oklch(20% 0.02 68)
  textMuted   at oklch(42% 0.02 68)
  border      at oklch(50% 0.08 36)
  brandHover  at oklch(39% 0.14 36)
  accent      at oklch(45% 0.13 201)
  onAccent    at oklch(96% 0.015 201)
  onBrand     at oklch(96% 0.015 36)
  link        at oklch(45% 0.14 36)
  success     at oklch(46% 0.14 148)
  warning     at oklch(46% 0.14 80)
  danger      at oklch(46% 0.15 24)
  cannon      at oklch(42% 0.14 56)
  projectile  at oklch(44% 0.15 184)
}

theme powerUp {
  var canvasL   = 0.93
  var canvasC   = 0.032
  var canvasH   = 152
  var brandL    = 0.44
  var brandC    = 0.15
  var brandH    = 350
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.19
  var mutedL    = 0.41
  var borderL   = 0.49
  var accentC   = 0.14
  var onBrandL  = 0.96
  var onAccentL = 0.96
  var statusL   = 0.46
  var focalL    = 0.44
  skyTop      at oklch(78% 0.11 178)
  skyHorizon  at oklch(94% 0.05 148)
  ground      at oklch(70% 0.12 142)
  matEarth    at oklch(58% 0.12 146)
  matSand     at oklch(86% 0.12 92)
  matWood     at oklch(64% 0.14 50)
  matConcrete at oklch(78% 0.04 190)
  matSteel    at oklch(58% 0.11 248)
  matTnt      at oklch(58% 0.20 26)
  targetRing  at oklch(56% 0.20 352)
  targetCore  at oklch(88% 0.15 96)
  blast       at oklch(80% 0.17 58)
  stressLow   at oklch(60% 0.15 148)
  stressHigh  at oklch(56% 0.19 24)
  canvas      at oklch(93% 0.032 152)
  brand       at oklch(44% 0.15 350)
  readingGray at oklch(24% 0.02 155)
  surface1    at oklch(88% 0.032 160)
  surface2    at oklch(83% 0.032 168)
  text        at oklch(19% 0.02 155)
  textMuted   at oklch(41% 0.02 155)
  border      at oklch(49% 0.08 350)
  brandHover  at oklch(38% 0.15 350)
  accent      at oklch(44% 0.14 155)
  onAccent    at oklch(96% 0.015 155)
  onBrand     at oklch(96% 0.015 350)
  link        at oklch(44% 0.15 350)
  success     at oklch(46% 0.14 148)
  warning     at oklch(46% 0.14 80)
  danger      at oklch(46% 0.15 24)
  cannon      at oklch(42% 0.14 10)
  projectile  at oklch(44% 0.15 138)
}

theme canyonPop {
  var canvasL   = 0.93
  var canvasC   = 0.042
  var canvasH   = 62
  var brandL    = 0.44
  var brandC    = 0.16
  var brandH    = 258
  var stepL     = -0.05
  var hoverStep = -0.06
  var textL     = 0.19
  var mutedL    = 0.41
  var borderL   = 0.48
  var accentC   = 0.15
  var onBrandL  = 0.96
  var onAccentL = 0.96
  var statusL   = 0.46
  var focalL    = 0.44
  skyTop      at oklch(68% 0.16 244)
  skyHorizon  at oklch(86% 0.12 68)
  ground      at oklch(64% 0.15 48)
  matEarth    at oklch(56% 0.14 44)
  matSand     at oklch(84% 0.14 82)
  matWood     at oklch(62% 0.15 58)
  matConcrete at oklch(78% 0.04 70)
  matSteel    at oklch(56% 0.13 248)
  matTnt      at oklch(58% 0.21 26)
  targetRing  at oklch(56% 0.21 24)
  targetCore  at oklch(88% 0.16 94)
  blast       at oklch(80% 0.18 60)
  stressLow   at oklch(62% 0.15 148)
  stressHigh  at oklch(56% 0.20 24)
  canvas      at oklch(93% 0.042 62)
  brand       at oklch(44% 0.16 258)
  readingGray at oklch(24% 0.02 52)
  surface1    at oklch(88% 0.042 70)
  surface2    at oklch(83% 0.042 78)
  text        at oklch(19% 0.02 52)
  textMuted   at oklch(41% 0.02 52)
  border      at oklch(48% 0.08 258)
  brandHover  at oklch(38% 0.16 258)
  accent      at oklch(46% 0.15 63)
  onAccent    at oklch(96% 0.015 63)
  onBrand     at oklch(96% 0.015 258)
  link        at oklch(44% 0.16 258)
  success     at oklch(46% 0.14 148)
  warning     at oklch(46% 0.14 80)
  danger      at oklch(46% 0.15 24)
  cannon      at oklch(42% 0.15 278)
  projectile  at oklch(44% 0.15 46)
}

theme acmeCarnival {
  var canvasL   = 0.19
  var canvasC   = 0.068
  var canvasH   = 274
  var brandL    = 0.82
  var brandC    = 0.16
  var brandH    = 82
  var stepL     = 0.055
  var hoverStep = -0.06
  var textL     = 0.95
  var mutedL    = 0.79
  var borderL   = 0.58
  var accentC   = 0.16
  var onBrandL  = 0.16
  var onAccentL = 0.16
  var statusL   = 0.80
  var focalL    = 0.86
  skyTop      at oklch(24% 0.12 278)
  skyHorizon  at oklch(54% 0.16 30)
  ground      at oklch(34% 0.11 168)
  matEarth    at oklch(46% 0.12 168)
  matSand     at oklch(84% 0.15 86)
  matWood     at oklch(68% 0.16 42)
  matConcrete at oklch(74% 0.06 274)
  matSteel    at oklch(62% 0.14 232)
  matTnt      at oklch(64% 0.21 24)
  targetRing  at oklch(64% 0.21 18)
  targetCore  at oklch(92% 0.15 96)
  blast       at oklch(84% 0.18 62)
  stressLow   at oklch(78% 0.16 154)
  stressHigh  at oklch(68% 0.20 22)
  canvas      at oklch(19% 0.068 274)
  brand       at oklch(82% 0.16 82)
  readingGray at oklch(92% 0.02 270)
  surface1    at oklch(24.5% 0.068 282)
  surface2    at oklch(30% 0.068 290)
  text        at oklch(95% 0.02 270)
  textMuted   at oklch(79% 0.02 270)
  border      at oklch(58% 0.08 82)
  brandHover  at oklch(76% 0.16 82)
  accent      at oklch(80% 0.16 247)
  onAccent    at oklch(16% 0.015 247)
  onBrand     at oklch(16% 0.015 82)
  link        at oklch(82% 0.16 82)
}
`,
};
