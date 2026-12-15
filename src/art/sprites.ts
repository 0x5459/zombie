import Phaser from 'phaser';
import { createRng } from '../rules/rng.ts';
import type { WeaponId } from '../rules/types.ts';
import { PAL } from './palette.ts';
import { PixelSurface, registerPixelTexture } from './pixelCanvas.ts';

function buildGroundAndClearingTextures(scene: Phaser.Scene): void {
  // 1. Lush, calm woodland loam & mossy turf (128x128 seamless)
  const forest = new PixelSurface(128, 128);
  const rng = createRng(7741);
  forest.rect(0, 0, 128, 128, PAL.turf[1], 116);

  // Soft mossy soil patches (low contrast so actors & trees pop!)
  for (let i = 0; i < 160; i++) {
    const x = rng.int(0, 124);
    const y = rng.int(0, 124);
    const rx = rng.range(3, 9);
    const ry = rng.range(2.5, 6);
    const col = rng.chance(0.55) ? PAL.turf[2] : rng.chance(0.5) ? PAL.turf[0] : PAL.turf[3];
    forest.dome(x, y, rx, ry, col, 114, 128);
  }

  // Delicate pine needle scatter & grass blades (2-3px painterly clusters)
  for (let i = 0; i < 90; i++) {
    const x = rng.int(3, 124);
    const y = rng.int(3, 124);
    const c1 = rng.chance(0.6) ? PAL.pine[2] : PAL.turf[4];
    const c2 = rng.chance(0.5) ? PAL.pine[3] : PAL.pine[4];
    forest.rect(x, y, 2, 2, c1, 132);
    forest.px(x + 1, y - 1, c2, 142);
    if (rng.chance(0.45)) forest.px(x - 1, y - 1, c1, 138);
  }

  // Tiny fallen dry twigs & brown woodland leaves
  for (let i = 0; i < 26; i++) {
    const x = rng.int(4, 122);
    const y = rng.int(4, 122);
    forest.rect(x, y, 2, 1, PAL.bark[3], 130);
    if (rng.chance(0.4)) forest.px(x + 2, y + 1, PAL.bark[4], 132);
  }

  // Sparse tiny woodland wildflowers & red-cap toadstools (quiet 1-2px charm!)
  for (let i = 0; i < 12; i++) {
    const x = rng.int(6, 120);
    const y = rng.int(6, 120);
    if (rng.chance(0.65)) {
      forest.px(x, y, PAL.pine[4], 136);
      forest.px(x, y - 1, rng.chance(0.5) ? '#d9d49c' : '#8cb8d6', 145);
    } else {
      forest.px(x, y, PAL.stone[5], 136);
      forest.rect(x - 1, y - 1, 3, 1, PAL.roof[4], 145);
    }
  }
  registerPixelTexture(scene, 'tile_forest', forest, true, 0.75);

  // 2. Bespoke 512x512 Organic Handcrafted Forest Camp Clearing (ZERO harsh brick square!)
  const clearing = new PixelSurface(512, 512);
  const cr = createRng(99123);
  const cx = 256;
  const cy = 256;

  // Step A: Irregular feathered warm packed-earth forest clearing + 4 winding trailheads
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 2) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Organic hand-sculpted perimeter wobble
      const wobble =
        Math.sin(ang * 4) * 14 +
        Math.sin(ang * 7 + 1.2) * 8 +
        Math.cos(ang * 11 - 0.5) * 5;
      const onPath =
        (Math.abs(dx) < 22 + Math.sin(dy * 0.05) * 5 && dist < 248) ||
        (Math.abs(dy) < 22 + Math.sin(dx * 0.05) * 5 && dist < 248);

      const effR = 200 + wobble;
      if (dist <= effR || onPath) {
        const edgeFade = onPath ? Math.max(0, (dist - 210) / 38) : Math.max(0, (dist - (effR - 22)) / 22);
        // Dithered organic fade into mossy forest floor
        if (edgeFade > 0.75 && ((x + y) & 2) === 0) continue;
        if (edgeFade > 0.45 && cr.chance(edgeFade * 0.65)) continue;

        const baseTone =
          dist < 118
            ? cr.chance(0.55)
              ? PAL.dirt[2]
              : PAL.dirt[1]
            : edgeFade > 0.3
              ? cr.chance(0.5)
                ? PAL.turf[3]
                : PAL.dirt[1]
              : cr.chance(0.5)
                ? PAL.dirt[1]
                : PAL.dirt[2];
        clearing.rect(x, y, 2, 2, baseTone, 118);
      }
    }
  }

  // Step B: Warm central ash & hearth ring under the Keep cabin
  clearing.dome(cx, cy + 8, 66, 52, PAL.dirt[3], 122, 136);
  clearing.dome(cx, cy + 10, 48, 36, PAL.stone[2], 126, 140);

  // Step C: Irregular weathered mossy cobblestones clustered organically around hearth, walls & roads!
  const placeStoneSlab = (sx: number, sy: number, sw: number, sh: number) => {
    const tone = cr.chance(0.45) ? PAL.stone[3] : cr.chance(0.5) ? PAL.stone[2] : PAL.stone[4];
    const hi = tone === PAL.stone[4] ? PAL.stone[5] : PAL.stone[4];
    const lo = PAL.stone[1];
    // Rounded slab shape (cut corners)
    clearing.rect(sx + 1, sy, sw - 2, sh, tone, 134);
    clearing.rect(sx, sy + 1, sw, sh - 2, tone, 134);
    // Subtle top highlight + bottom shadow
    clearing.rect(sx + 1, sy, sw - 2, 1, hi, 146);
    clearing.rect(sx + 1, sy + sh - 1, sw - 2, 1, lo, 118);
    // Occasional tiny crack or moss speck
    if (cr.chance(0.32)) clearing.rect(sx, sy + sh - 2, 2, 2, PAL.pine[3], 130);
  };

  // Concentric organic cobblestone rings around the camp center (radii 46..178)
  for (let ringR = 46; ringR <= 178; ringR += 15) {
    const count = Math.round((Math.PI * 2 * ringR) / 17);
    for (let i = 0; i < count; i++) {
      // Leave organic dirt gaps further out so it feels aged & natural
      const skipChance = ringR > 135 ? 0.36 : ringR > 95 ? 0.18 : 0.08;
      if (cr.chance(skipChance)) continue;
      const ang = (i / count) * Math.PI * 2 + cr.range(-0.04, 0.04);
      const sx = Math.round(cx + Math.cos(ang) * (ringR + cr.range(-3, 3)));
      const sy = Math.round(cy + Math.sin(ang) * (ringR + cr.range(-3, 3)));
      const sw = cr.int(8, 13);
      const sh = cr.int(6, 10);
      placeStoneSlab(sx - Math.floor(sw / 2), sy - Math.floor(sh / 2), sw, sh);
    }
  }

  // Winding stepping stones along the 4 cardinal paths out into the forest
  const pathDirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ] as const;
  for (const [dx, dy] of pathDirs) {
    for (let d = 155; d <= 238; d += 12) {
      const jitter = cr.int(-7, 7);
      const sx = cx + dx * d + (dy !== 0 ? jitter : 0);
      const sy = cy + dy * d + (dx !== 0 ? jitter : 0);
      placeStoneSlab(sx - 5, sy - 4, cr.int(9, 13), cr.int(7, 10));
      if (cr.chance(0.55)) {
        const sx2 = cx + dx * (d + 4) + (dy !== 0 ? -jitter : 0);
        const sy2 = cy + dy * (d + 4) + (dx !== 0 ? -jitter : 0);
        placeStoneSlab(sx2 - 4, sy2 - 3, cr.int(7, 10), cr.int(6, 8));
      }
    }
  }

  // Scattered pebbles, moss tufts & creeping grass around outer camp rim
  for (let i = 0; i < 220; i++) {
    const ang = cr.range(0, Math.PI * 2);
    const r = cr.range(85, 220);
    const px = Math.round(cx + Math.cos(ang) * r);
    const py = Math.round(cy + Math.sin(ang) * r);
    if (r > 165 && cr.chance(0.65)) {
      clearing.rect(px, py, 3, 2, PAL.pine[2], 128);
      clearing.px(px + 1, py - 1, PAL.pine[4], 136);
    } else {
      clearing.rect(px, py, 2, 2, cr.chance(0.5) ? PAL.stone[3] : PAL.dirt[3], 126);
    }
  }

  // Keep camp clearing normal strength gentle (0.65) so firelight glows silky smooth, never harsh noisy bricks!
  registerPixelTexture(scene, 'camp_clearing', clearing, true, 0.65);

  // 3. Organic Title Screen Hearth Clearing (240x180)
  const tClear = new PixelSurface(240, 180);
  const tr = createRng(5519);
  for (let y = 0; y < 180; y += 2) {
    for (let x = 0; x < 240; x += 2) {
      const nx = (x - 120) / 106;
      const ny = (y - 90) / 76;
      const d = Math.hypot(nx, ny) + Math.sin(Math.atan2(ny, nx) * 5) * 0.08;
      if (d < 1.0) {
        if (d > 0.8 && tr.chance((d - 0.8) * 3.5)) continue;
        tClear.rect(x, y, 2, 2, d < 0.65 ? PAL.dirt[2] : PAL.dirt[1], 118);
      }
    }
  }
  for (let i = 0; i < 85; i++) {
    const a = tr.range(0, Math.PI * 2);
    const r = Math.sqrt(tr.next());
    const sx = Math.round(120 + Math.cos(a) * r * 86);
    const sy = Math.round(90 + Math.sin(a) * r * 58);
    const sw = tr.int(8, 12);
    const sh = tr.int(6, 9);
    const col = tr.chance(0.5) ? PAL.stone[3] : PAL.stone[2];
    tClear.rect(sx - 4, sy - 3, sw, sh, col, 134);
    tClear.rect(sx - 4, sy - 3, sw, 1, PAL.stone[4], 144);
  }
  registerPixelTexture(scene, 'title_clearing', tClear, true, 0.65);
}

function buildWorldProps(scene: Phaser.Scene): void {
  // Lush forest ferns (3 variants, 16x12)
  for (let v = 0; v < 3; v++) {
    const s = new PixelSurface(16, 12);
    const cDark = v === 2 ? PAL.oak[2] : PAL.pine[2];
    const cMid = v === 2 ? PAL.oak[4] : PAL.pine[4];
    const cHi = v === 2 ? PAL.oak[5] : PAL.pine[5];
    s.line(8, 10, 2, 5, cDark, 140);
    s.line(8, 10, 14, 5, cDark, 140);
    s.line(8, 10, 5, 2, cMid, 160);
    s.line(8, 10, 11, 2, cMid, 160);
    s.line(8, 10, 8, 1, cHi, 175);
    s.rect(3, 4, 2, 2, cMid, 155);
    s.rect(11, 4, 2, 2, cMid, 155);
    registerPixelTexture(scene, `prop_fern_${v}`, s, true, 1.1);
  }

  // Mossy woodland boulders (2 variants, 18x14)
  for (let v = 0; v < 2; v++) {
    const s = new PixelSurface(18, 14);
    s.shadowOval(9, 11, 7, 2.5, 0.35);
    s.dome(9, 8, 6.5 - v, 4.5, PAL.stone[2], 130, 210);
    s.dome(8, 7, 4.5 - v * 0.5, 3, PAL.stone[4], 175, 235);
    s.rect(5, 5, 4, 2, PAL.pine[4], 220); // moss cap
    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `prop_rock_${v}`, s, true, 1.8);
  }

  // Camp decorative wooden lantern post (14x24) + emissive glow
  const lp = new PixelSurface(14, 24);
  const lpg = new PixelSurface(14, 24);
  lp.shadowOval(7, 22, 4, 2, 0.4);
  lp.rect(6, 8, 2, 14, PAL.bark[2], 165);
  lp.rect(6, 7, 5, 2, PAL.bark[3], 185);
  lp.rect(9, 9, 4, 5, PAL.iron[2], 210);
  lp.rect(10, 10, 2, 3, PAL.fire[3], 250);
  lpg.rect(10, 10, 2, 3, PAL.fire[4], 255);
  lp.outline(PAL.pine[0]);
  registerPixelTexture(scene, 'prop_lantern_post', lp, true, 1.6);
  registerPixelTexture(scene, 'prop_lantern_glow', lpg, false);

  // Camp woodpile & barrels for lived-in atmosphere
  const wp = new PixelSurface(22, 16);
  wp.shadowOval(11, 13, 9, 3, 0.4);
  for (let row = 0; row < 3; row++) {
    const count = 4 - row;
    for (let i = 0; i < count; i++) {
      const lx = 3 + row * 2 + i * 4;
      const ly = 10 - row * 3;
      wp.rect(lx, ly, 4, 3, PAL.bark[3], 180 + row * 15);
      wp.rect(lx + 1, ly, 2, 2, PAL.bark[6], 215 + row * 10);
    }
  }
  wp.outline(PAL.pine[0]);
  registerPixelTexture(scene, 'prop_woodpile', wp, true, 1.8);
}

function buildTreeTextures(scene: Phaser.Scene): void {
  // 1. Towering Painterly Nordic Pines (5 distinct variants, 36x52)
  for (let v = 0; v < 5; v++) {
    const rng = createRng(1010 + v * 337);
    const s = new PixelSurface(36, 52);
    const lean = v === 1 ? -1 : v === 2 ? 1 : 0;
    const tallShift = v === 3 ? -3 : v === 4 ? 2 : 0;

    // Soft dithered canopy shadow on the forest floor
    s.shadowOval(18, 46, 13, 4.5, 0.44);

    // Gnarled root flare & ridged bark trunk
    s.rect(15, 34, 6, 13, PAL.bark[1], 145);
    s.rect(16, 35, 3, 12, PAL.bark[3], 190);
    s.px(17, 37, PAL.bark[4], 205);
    s.px(17, 41, PAL.bark[4], 205);
    // Root claws gripping soil
    s.rect(13, 44, 3, 3, PAL.bark[2], 150);
    s.rect(20, 44, 3, 3, PAL.bark[2], 150);

    // 4 layered asymmetric drooping conifer bough tiers (painterly leaf clusters!)
    const tiers = [
      { y: 34 + tallShift * 0.3, rx: 13.5, ry: 6.5, topHi: false },
      { y: 26 + tallShift * 0.5, rx: 11.5, ry: 6.2, topHi: false },
      { y: 18 + tallShift * 0.7, rx: 8.8, ry: 5.8, topHi: true },
      { y: 10 + tallShift, rx: 5.5, ry: 5.5, topHi: true },
    ];
    for (let t = 0; t < tiers.length; t++) {
      const tr = tiers[t]!;
      const cx = 18 + lean * (t >= 2 ? 1 : 0);
      s.leafCluster(
        cx,
        tr.y,
        tr.rx,
        tr.ry,
        PAL.pine[1],
        t >= 2 ? PAL.pine[3] : PAL.pine[2],
        t >= 2 ? PAL.pine[5] : PAL.pine[4],
        rng,
        tr.topHi ? PAL.pine[6] : undefined,
      );
      // Exposed dark trunk glimpse between lower boughs
      if (t === 0) s.rect(17, Math.round(tr.y + 2), 2, 3, PAL.bark[2], 140);
    }
    // Sharp spire pine crown tip
    s.rect(17 + lean, Math.max(2, 4 + tallShift), 2, 4, PAL.pine[4], 240);
    s.px(17 + lean, Math.max(1, 3 + tallShift), PAL.pine[6], 255);

    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `tree_pine_${v}`, s, true, 2.1);
  }

  // 2. Massive Broadleaf Thick-Bark Oaks (4 distinct variants, 46x58)
  for (let v = 0; v < 4; v++) {
    const rng = createRng(2040 + v * 509);
    const s = new PixelSurface(46, 58);
    const autumnHint = v === 3;
    const cShad = autumnHint ? '#261d17' : PAL.oak[1];
    const cMid = autumnHint ? '#5e4526' : PAL.oak[3];
    const cHi = autumnHint ? '#a87b39' : PAL.oak[5];
    const cTop = autumnHint ? '#deb35d' : PAL.oak[6];

    s.shadowOval(23, 51, 17, 5.5, 0.44);

    // Wide gnarled oak trunk & mossy root buttresses
    s.rect(18, 32, 10, 20, PAL.bark[1], 150);
    s.rect(19, 33, 6, 18, PAL.bark[3], 195);
    s.rect(20, 35, 2, 14, PAL.bark[5], 215);
    // Moss patch on left trunk
    s.rect(18, 43, 3, 4, PAL.pine[4], 185);
    // Sprawling root flares
    s.rect(14, 48, 5, 4, PAL.bark[2], 155);
    s.rect(27, 48, 5, 4, PAL.bark[2], 155);
    s.line(18, 35, 13, 29, PAL.bark[2], 170);
    s.line(27, 35, 33, 29, PAL.bark[2], 170);

    // Lush 5-cloud billowing broadleaf crown!
    const clouds = [
      { x: 13, y: 26, rx: 10.5, ry: 8.5, hi: false },
      { x: 33, y: 26, rx: 10.5, ry: 8.5, hi: false },
      { x: 23, y: 28, rx: 12.5, ry: 8.5, hi: false },
      { x: 16, y: 16, rx: 10.5, ry: 8.5, hi: true },
      { x: 29, y: 17, rx: 10, ry: 8, hi: true },
      { x: 22, y: 12, rx: 11.5, ry: 8.5, hi: true },
    ];
    for (const c of clouds) {
      s.leafCluster(
        c.x + rng.range(-1.2, 1.2),
        c.y + rng.range(-1, 1),
        c.rx,
        c.ry,
        cShad,
        cMid,
        cHi,
        rng,
        c.hi ? cTop : undefined,
      );
    }

    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `tree_oak_${v}`, s, true, 2.2);
  }

  // 3. Monumental Outer Ancient Spirit Trees (4 distinct variants, 54x68) + Unlit Emissive Rune Layer
  for (let v = 0; v < 4; v++) {
    const rng = createRng(3090 + v * 733);
    const s = new PixelSurface(54, 68);
    const glow = new PixelSurface(54, 68);
    const goldenSoul = v === 3;
    const runeCol = goldenSoul ? PAL.fire[3] : PAL.soul[4];
    const runeCore = goldenSoul ? PAL.fire[4] : PAL.soul[5];

    s.shadowOval(27, 61, 20, 6, 0.48);

    // Colossal twisted silver-bark ancient trunk + sweeping root arches
    s.rect(20, 34, 14, 27, PAL.iron[1], 160);
    s.rect(22, 35, 8, 25, PAL.iron[2], 205);
    s.rect(23, 37, 3, 21, PAL.iron[3], 225);
    s.rect(14, 56, 8, 6, PAL.iron[1], 165);
    s.rect(32, 56, 8, 6, PAL.iron[1], 165);
    s.line(21, 38, 13, 30, PAL.iron[2], 185);
    s.line(33, 38, 41, 30, PAL.iron[2], 185);

    // Ethereal violet-indigo multi-tiered spirit canopy
    const clouds = [
      { x: 14, y: 28, rx: 12, ry: 9.5, hi: false },
      { x: 40, y: 28, rx: 12, ry: 9.5, hi: false },
      { x: 27, y: 31, rx: 14, ry: 9.5, hi: false },
      { x: 18, y: 17, rx: 12, ry: 9.5, hi: true },
      { x: 35, y: 18, rx: 12, ry: 9.5, hi: true },
      { x: 27, y: 13, rx: 13.5, ry: 9.5, hi: true },
    ];
    for (const c of clouds) {
      s.leafCluster(c.x, c.y, c.rx, c.ry, PAL.soul[0], PAL.soul[1], PAL.soul[2], rng, PAL.soul[3]);
    }

    // Glowing arcane bark fissures & canopy spirit blossoms (unlit emissive!)
    for (let y = 37; y <= 56; y += 3) {
      const rx = 26 + Math.round(Math.sin(y * 0.4 + v) * 2);
      s.rect(rx, y, 2, 2, runeCol, 245);
      glow.rect(rx, y, 2, 2, runeCol, 255);
      glow.px(rx, y, runeCore, 255);
    }
    for (let i = 0; i < 11; i++) {
      const bx = rng.int(10, 42);
      const by = rng.int(8, 32);
      s.rect(bx, by, 2, 2, runeCol, 255);
      glow.rect(bx, by, 2, 2, runeCore, 255);
      if (i % 3 === 0) glow.px(bx + 1, by + 2, runeCol, 255);
    }

    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `tree_ancient_${v}`, s, true, 2.3);
    registerPixelTexture(scene, `tree_ancient_glow_${v}`, glow, false);
  }

  // 4. Daily Wonder Shrine Trees (2 variants, 54x68) + Golden Sanctuary Glow
  for (let v = 0; v < 2; v++) {
    const rng = createRng(4111 + v * 211);
    const s = new PixelSurface(54, 68);
    const glow = new PixelSurface(54, 68);
    s.shadowOval(27, 61, 20, 6, 0.46);
    s.rect(20, 34, 14, 27, PAL.bark[2], 165);
    s.rect(22, 35, 8, 25, PAL.bark[4], 210);
    s.rect(15, 56, 24, 5, PAL.bark[3], 170);
    // Carved golden shrine hollow in trunk
    s.rect(23, 42, 8, 10, PAL.fire[1], 210);
    s.rect(24, 43, 6, 8, PAL.fire[3], 245);
    s.rect(25, 44, 4, 6, PAL.fire[4], 255);
    glow.rect(24, 43, 6, 8, PAL.fire[3], 255);
    glow.rect(25, 44, 4, 6, PAL.fire[4], 255);
    // Shimmering autumn-gold sacred canopy
    const clouds = [
      { x: 15, y: 26, rx: 12, ry: 9.5 },
      { x: 39, y: 26, rx: 12, ry: 9.5 },
      { x: 27, y: 15, rx: 15, ry: 11 },
      { x: 27, y: 28, rx: 14, ry: 9 },
    ];
    for (const c of clouds) {
      s.leafCluster(c.x, c.y, c.rx, c.ry, PAL.roof[1], PAL.roof[3], PAL.fire[2], rng, PAL.fire[3]);
    }
    for (let i = 0; i < 8; i++) {
      const gx = rng.int(12, 40);
      const gy = rng.int(10, 30);
      glow.rect(gx, gy, 2, 2, PAL.fire[4], 255);
    }
    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `tree_wonder_${v}`, s, true, 2.2);
    registerPixelTexture(scene, `tree_wonder_glow_${v}`, glow, false);
  }

  // 5. Cut Tree Stumps with root flares & growth rings
  const stumpConfigs = [
    { key: 'stump_pine', w: 18, h: 14, bark: PAL.bark[2], hi: PAL.bark[4], ring: PAL.bark[6] },
    { key: 'stump_oak', w: 22, h: 16, bark: PAL.bark[1], hi: PAL.bark[3], ring: PAL.bark[5] },
    { key: 'stump_ancient', w: 24, h: 18, bark: PAL.iron[1], hi: PAL.iron[3], ring: PAL.soul[4] },
  ] as const;
  for (const cfg of stumpConfigs) {
    const s = new PixelSurface(cfg.w, cfg.h);
    s.shadowOval(cfg.w / 2, cfg.h - 3, cfg.w * 0.42, 3, 0.36);
    s.rect(4, 6, cfg.w - 8, cfg.h - 9, cfg.bark, 150);
    s.rect(5, 7, Math.floor((cfg.w - 10) * 0.5), cfg.h - 10, cfg.hi, 185);
    s.rect(2, cfg.h - 6, 3, 3, cfg.bark, 145);
    s.rect(cfg.w - 5, cfg.h - 6, 3, 3, cfg.bark, 145);
    s.dome(cfg.w / 2, 6, (cfg.w - 8) / 2, 3.2, cfg.ring, 190, 235);
    s.dome(cfg.w / 2, 6, (cfg.w - 14) / 2, 1.5, cfg.hi, 180, 210);
    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, cfg.key, s, true, 1.8);
  }
}

function buildPlayerTextures(scene: Phaser.Scene): void {
  // Expressive hooded Nightwatch Ranger (24x30, 4 fluid stride frames)
  for (let f = 0; f < 4; f++) {
    const s = new PixelSurface(24, 30);
    const bounce = f === 1 || f === 3 ? -1 : 0;
    const legL = f === 1 ? -1 : f === 3 ? 1 : 0;
    const legR = -legL;
    const scarfWave = f === 1 ? -1 : f === 3 ? 1 : 0;

    s.shadowOval(12, 27, 7, 2.5, 0.45);

    // Boots & cuffed trousers
    s.rect(8, 22 + legL, 3, 5, PAL.bark[1], 145);
    s.rect(8, 22 + legL, 2, 2, PAL.bark[3], 165);
    s.rect(13, 22 + legR, 3, 5, PAL.bark[1], 145);
    s.rect(13, 22 + legR, 2, 2, PAL.bark[3], 165);

    // Flowing layered indigo ranger cloak
    s.rect(6, 13 + bounce, 12, 11, PAL.cloak[1], 170);
    s.rect(7, 13 + bounce, 10, 10, PAL.cloak[2], 195);
    s.rect(8, 14 + bounce, 4, 8, PAL.cloak[3], 215);
    // Leather chest strap & brass buckle
    s.line(7, 14 + bounce, 16, 20 + bounce, PAL.bark[3], 220);
    s.rect(11, 17 + bounce, 2, 2, PAL.fire[3], 240);

    // Fluttering crimson ranger scarf tail
    s.rect(7, 12 + bounce, 10, 2, PAL.crimson[2], 215);
    s.rect(3, 13 + bounce + scarfWave, 4, 3, PAL.crimson[3], 210);
    s.rect(2, 15 + bounce + scarfWave, 3, 3, PAL.crimson[2], 195);

    // Sculpted ranger hood + face in shadow + bright eyes
    s.dome(12, 8 + bounce, 6, 5.5, PAL.cloak[2], 185, 245);
    s.rect(8, 3 + bounce, 8, 2, PAL.cloak[4], 250);
    s.rect(8, 7 + bounce, 8, 5, PAL.skin[1], 195);
    s.rect(9, 7 + bounce, 6, 4, PAL.skin[2], 215);
    // Deep hood brow shadow + keen eyes
    s.rect(8, 6 + bounce, 8, 1, PAL.cloak[0], 205);
    s.px(10, 8 + bounce, '#111520', 225);
    s.px(14, 8 + bounce, '#111520', 225);
    s.px(10, 9 + bounce, PAL.skin[3], 225);

    // Warm swinging brass lantern held at right side
    s.rect(17, 15 + bounce, 4, 6, PAL.iron[2], 225);
    s.rect(18, 16 + bounce, 2, 4, PAL.fire[3], 250);
    s.px(18, 17 + bounce, PAL.fire[4], 255);

    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, `player_${f}`, s, true, 2.0);
  }
}

function buildKeepAndFireTextures(scene: Phaser.Scene): void {
  // Roaring pixel campfire flame frames (20x22, unlit emissive)
  for (let f = 0; f < 4; f++) {
    const s = new PixelSurface(20, 22);
    const sway = f === 1 ? 1 : f === 3 ? -1 : 0;
    // Crossed charred logs under fire
    s.line(4, 18, 15, 15, PAL.bark[2]);
    s.line(4, 15, 15, 18, PAL.bark[3]);
    s.dome(10, 15, 6.5, 4.5, PAL.fire[1]);
    s.dome(10 + sway, 12, 5, 6, PAL.fire[2]);
    s.dome(10 - sway, 13, 3.2, 4.2, PAL.fire[3]);
    s.rect(9, 12, 2, 4, PAL.fire[4]);
    // Rising tongue & ember sparks
    s.rect(9 + sway, 5 - (f % 2), 2, 2, PAL.fire[3]);
    s.px(6 - sway, 7 + (f % 2), PAL.fire[4]);
    s.px(14 + sway, 8 - (f % 2), PAL.fire[3]);
    registerPixelTexture(scene, `fire_${f}`, s, false);
  }

  // Keep Lv1: Cozy 3/4 Handcrafted Timber Watch-Lodge + Hearth + Anvil (84x84)
  const k1 = new PixelSurface(84, 84);
  k1.shadowOval(42, 70, 36, 11, 0.45);
  // Stone foundation plinth
  k1.rect(14, 54, 56, 10, PAL.stone[2], 150);
  k1.rect(14, 54, 56, 2, PAL.stone[4], 185);
  // Horizontal notched timber cabin walls
  k1.rect(16, 33, 52, 24, PAL.bark[3], 175);
  for (let y = 36; y < 56; y += 4) {
    k1.rect(15, y, 54, 1, PAL.bark[1], 140);
    // Protruding log-end joinery on left & right corners
    k1.rect(13, y - 2, 3, 3, PAL.bark[4], 205);
    k1.rect(68, y - 2, 3, 3, PAL.bark[2], 185);
  }
  // Roof overhang cast shadow along top wall
  k1.rect(16, 33, 52, 3, PAL.bark[1], 155);
  // Warm arched plank door with iron hinges + wooden porch step
  k1.rect(35, 41, 14, 16, PAL.bark[1], 130);
  k1.rect(37, 43, 10, 14, PAL.bark[4], 165);
  k1.rect(37, 46, 4, 1, PAL.iron[3], 195);
  k1.rect(37, 52, 4, 1, PAL.iron[3], 195);
  k1.rect(33, 57, 18, 4, PAL.stone[4], 175);
  // Shuttered warm-lit mullioned windows
  for (const wx of [21, 54]) {
    k1.rect(wx - 2, 40, 11, 10, PAL.bark[2], 195);
    k1.rect(wx, 41, 7, 8, PAL.fire[3], 245);
    k1.rect(wx + 1, 42, 5, 5, PAL.fire[4], 255);
    k1.rect(wx + 3, 41, 1, 8, PAL.bark[2], 215);
    k1.rect(wx, 45, 7, 1, PAL.bark[2], 215);
  }
  // Overlapping shingled pitched roof (rich terracotta-rust shingles + moss tufts!)
  for (let row = 0; row < 23; row++) {
    const inset = Math.floor(row * 1.05);
    const rx = 10 + inset;
    const rw = 64 - inset * 2;
    const ry = 34 - row;
    const col = row % 4 === 0 ? PAL.roof[4] : row % 2 === 0 ? PAL.roof[3] : PAL.roof[2];
    k1.rect(rx, ry, rw, 2, col, 180 + row * 3);
    // Shingle notch seams
    for (let sx = rx + (row % 2) * 3; sx < rx + rw - 2; sx += 6) {
      k1.px(sx, ry + 1, PAL.roof[1], 165 + row * 3);
    }
  }
  // Roof ridge beam + moss cushion
  k1.rect(30, 10, 24, 3, PAL.roof[5], 250);
  k1.rect(34, 10, 5, 2, PAL.pine[4], 252);
  // Brick stone chimney with cap
  k1.rect(56, 7, 10, 20, PAL.stone[3], 215);
  k1.rect(56, 7, 4, 20, PAL.stone[4], 235);
  k1.rect(54, 5, 14, 3, PAL.stone[5], 250);
  // Front stone hearth ring + gleaming Blacksmith Anvil on left
  k1.dome(42, 69, 13, 6, PAL.stone[3], 155, 215);
  k1.dome(42, 69, 8, 3.8, PAL.fire[0], 190, 225);
  k1.rect(16, 65, 11, 5, PAL.iron[2], 205);
  k1.rect(14, 63, 14, 3, PAL.iron[4], 240);
  k1.rect(15, 62, 6, 1, PAL.iron[5], 255);
  k1.outline(PAL.pine[0]);
  registerPixelTexture(scene, 'keep_1', k1, true, 2.3);

  // Keep Lv2: Fortified Stone-Timber Outpost + Glowing Cyan Recall Obelisk (84x84)
  const k2 = new PixelSurface(84, 84);
  k2.shadowOval(42, 70, 38, 11, 0.46);
  // Heavy beveled stone lower keep
  k2.rect(12, 32, 60, 31, PAL.stone[2], 185);
  k2.rect(12, 32, 12, 31, PAL.stone[3], 210);
  k2.rect(60, 32, 12, 31, PAL.stone[3], 210);
  for (let y = 38; y < 62; y += 6) k2.rect(12, y, 60, 1, PAL.stone[1], 155);
  // Timber parapet loft & iron-banded eaves
  k2.rect(16, 19, 52, 14, PAL.bark[3], 205);
  k2.rect(12, 16, 60, 4, PAL.iron[3], 235);
  // Battlement crenels & crimson banners
  for (let x = 14; x <= 64; x += 10) k2.rect(x, 12, 6, 5, PAL.stone[4], 240);
  k2.rect(18, 36, 5, 14, PAL.crimson[2], 225);
  k2.rect(61, 36, 5, 14, PAL.crimson[2], 225);
  // Arched warm gate & lit windows
  k2.rect(34, 42, 16, 21, PAL.bark[1], 130);
  k2.rect(36, 44, 12, 19, PAL.fire[2], 215);
  k2.rect(38, 46, 8, 14, PAL.fire[3], 235);
  // Glowing Cyan Recall Beacon Spire on roof!
  k2.rect(37, 3, 10, 14, PAL.frost[1], 230);
  k2.rect(39, 2, 6, 12, PAL.frost[3], 250);
  k2.rect(41, 3, 2, 8, PAL.frost[4], 255);
  // Hearth + anvil
  k2.dome(42, 70, 13, 6, PAL.stone[4], 165, 225);
  k2.rect(14, 64, 13, 5, PAL.iron[3], 225);
  k2.outline(PAL.pine[0]);
  registerPixelTexture(scene, 'keep_2', k2, true, 2.4);

  // Keep Lv3: Ironclad & Gilded Dawn Citadel + Golden Sun Crest + Mortar Brazier (84x84)
  const k3 = new PixelSurface(84, 84);
  k3.shadowOval(42, 70, 40, 12, 0.5);
  // Twin corner iron towers + grand stone citadel core
  k3.rect(10, 24, 64, 40, PAL.iron[2], 195);
  k3.rect(8, 18, 15, 46, PAL.iron[3], 225);
  k3.rect(61, 18, 15, 46, PAL.iron[3], 225);
  // Gilded steel battlements
  for (let x = 8; x <= 68; x += 8) k3.rect(x, 14, 5, 5, PAL.iron[4], 245);
  k3.rect(10, 24, 64, 2, PAL.fire[3], 245);
  // Crimson-gold standards
  k3.rect(13, 30, 5, 18, PAL.crimson[3], 230);
  k3.rect(66, 30, 5, 18, PAL.crimson[3], 230);
  // Radiant Golden Sun-Wheel Rose Window
  k3.dome(42, 33, 9, 8, PAL.fire[3], 235, 255);
  k3.dome(42, 33, 5, 4.5, PAL.fire[4], 250, 255);
  // Glowing iron fortress gate
  k3.rect(33, 44, 18, 20, PAL.fire[1], 150);
  k3.rect(35, 46, 14, 18, PAL.fire[3], 230);
  // Blazing Dawn Mortar Cauldron atop roof
  k3.rect(32, 6, 20, 11, PAL.iron[3], 238);
  k3.dome(42, 6, 9, 4.5, PAL.fire[3], 245, 255);
  k3.dome(42, 5, 5, 2.5, PAL.fire[4], 255, 255);
  k3.dome(42, 70, 14, 6, PAL.stone[4], 170, 230);
  k3.outline(PAL.pine[0]);
  registerPixelTexture(scene, 'keep_3', k3, true, 2.5);
}

function buildDefenseTextures(scene: Phaser.Scene): void {
  // Hand-carved recessed mossy rune-stone plinth pads (replaces cheap wireframe debug circles!)
  const makePad = (key: string, w: number, h: number, accent: string, shape: 'rect' | 'round') => {
    const s = new PixelSurface(w, h);
    if (shape === 'round') {
      s.dome(w / 2, h / 2, w * 0.44, h * 0.42, PAL.stone[1], 115, 145);
      s.dome(w / 2, h / 2, w * 0.36, h * 0.34, PAL.stone[2], 130, 165);
      s.dome(w / 2, h / 2, w * 0.16, h * 0.15, accent, 165, 205);
    } else {
      s.rect(3, 3, w - 6, h - 6, PAL.stone[1], 118);
      s.rect(5, 5, w - 10, h - 10, PAL.stone[2], 138);
      s.rect(5, 5, w - 10, 1, PAL.stone[4], 155);
      s.dome(w / 2, h / 2, Math.min(w, h) * 0.18, Math.min(w, h) * 0.18, accent, 165, 205);
    }
    // 4 tiny wooden survey stakes + moss corner specs
    s.rect(4, 4, 3, 3, PAL.bark[4], 175);
    s.rect(w - 7, 4, 3, 3, PAL.bark[4], 175);
    s.rect(4, h - 7, 3, 3, PAL.bark[4], 175);
    s.rect(w - 7, h - 7, 3, 3, PAL.bark[4], 175);
    s.rect(2, h - 5, 3, 2, PAL.pine[3], 135);
    registerPixelTexture(scene, key, s, true, 1.1);
  };
  makePad('pad_wall_h', 60, 28, PAL.bark[5], 'rect');
  makePad('pad_wall_v', 28, 60, PAL.bark[5], 'rect');
  makePad('pad_tower', 36, 36, PAL.fire[3], 'round');
  makePad('pad_trap_h', 46, 32, PAL.iron[4], 'rect');
  makePad('pad_trap_v', 32, 46, PAL.iron[4], 'rect');

  // Detailed 3/4 Walls (Horizontal 60x30 & Vertical 30x60)
  const makeWall = (key: string, horiz: boolean, style: 'lv1' | 'thorn2' | 'thorn3' | 'tesla2' | 'tesla3' | 'ruin') => {
    const w = horiz ? 60 : 30;
    const h = horiz ? 30 : 60;
    const s = new PixelSurface(w, h);
    s.shadowOval(w / 2, h - 4, w * 0.45, horiz ? 5 : 8, 0.4);

    if (style === 'ruin') {
      s.rect(4, 6, w - 8, h - 10, PAL.stone[1], 115);
      for (let i = 0; i < 8; i++) {
        const bx = 6 + ((i * 11) % Math.max(8, w - 16));
        const by = 6 + ((i * 13) % Math.max(8, h - 16));
        s.rect(bx, by, 7, 5, i % 2 === 0 ? PAL.stone[3] : PAL.bark[3], 155);
      }
      s.outline(PAL.pine[0]);
      registerPixelTexture(scene, key, s, true, 1.8);
      return;
    }

    const baseCol = style === 'lv1' ? PAL.bark[2] : style.startsWith('thorn') ? PAL.stone[2] : PAL.iron[2];
    s.rect(4, 7, w - 8, h - 10, baseCol, 175);

    // Rope-lashed sharpened logs / barbed crimson iron / glowing copper Tesla pylons
    const count = horiz ? 8 : 7;
    for (let i = 0; i < count; i++) {
      const px = horiz ? 5 + i * 6 + 1 : 6;
      const py = horiz ? 3 : 5 + i * 7 + 1;
      if (style === 'lv1') {
        s.rect(px, py + 2, 5, horiz ? 21 : 5, PAL.bark[3], 200);
        s.rect(px + 1, py + 2, 2, horiz ? 20 : 4, PAL.bark[5], 225);
        s.rect(px + 1, py, 3, 3, PAL.bark[6], 245); // sharpened wood tip
      } else if (style.startsWith('thorn')) {
        s.rect(px, py + 2, 5, horiz ? 20 : 5, PAL.iron[2], 210);
        s.rect(px + 1, py - 1, 3, 4, PAL.crimson[2], 240);
        s.px(px + 2, py - 1, style === 'thorn3' ? PAL.crimson[4] : PAL.crimson[3], 255);
      } else {
        s.rect(px, py + 2, 5, horiz ? 20 : 5, PAL.iron[3], 215);
        s.rect(px, py + 8, 5, 2, PAL.roof[4], 230); // copper coil winding
        s.dome(px + 2.5, py + 2, 2.8, 2.8, PAL.soul[4], 235, 255);
        if (style === 'tesla3') s.px(px + 2, py + 1, PAL.soul[5], 255);
      }
    }
    // Horizontal crossbeam bracing
    if (horiz) {
      s.rect(4, 15, w - 8, 3, style === 'lv1' ? PAL.bark[4] : PAL.iron[3], 230);
    } else {
      s.rect(12, 4, 4, h - 8, style === 'lv1' ? PAL.bark[4] : PAL.iron[3], 230);
    }

    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, key, s, true, 2.3);
  };

  for (const horiz of [true, false]) {
    const tag = horiz ? 'h' : 'v';
    makeWall(`wall_${tag}_1`, horiz, 'lv1');
    makeWall(`wall_${tag}_wall_thorn_2`, horiz, 'thorn2');
    makeWall(`wall_${tag}_wall_thorn_3`, horiz, 'thorn3');
    makeWall(`wall_${tag}_wall_tesla_2`, horiz, 'tesla2');
    makeWall(`wall_${tag}_wall_tesla_3`, horiz, 'tesla3');
    makeWall(`wall_${tag}_ruin`, horiz, 'ruin');
  }

  // Detailed 3/4 Watchtower Bases (36x46)
  const makeTowerBase = (key: string, body: string, trim: string, accent: string, isRuin = false) => {
    const s = new PixelSurface(36, 46);
    s.shadowOval(18, 41, 14, 4.5, 0.45);
    if (isRuin) {
      s.dome(18, 34, 13, 7, PAL.stone[1], 115, 150);
      s.rect(8, 26, 10, 9, PAL.stone[3], 170);
      s.rect(20, 29, 8, 7, PAL.bark[3], 160);
      s.outline(PAL.pine[0]);
      registerPixelTexture(scene, key, s, true, 1.9);
      return;
    }
    // Tapered base & stone buttress corners
    s.rect(6, 16, 24, 26, body, 185);
    s.rect(6, 16, 5, 26, trim, 210);
    s.rect(25, 16, 5, 26, trim, 200);
    // Stone courses
    for (let y = 22; y < 40; y += 5) s.rect(6, y, 24, 1, PAL.stone[1], 155);
    // Overhanging wooden watch platform & battlements
    s.rect(4, 11, 28, 7, trim, 232);
    for (let x = 5; x <= 27; x += 6) s.rect(x, 8, 4, 4, trim, 242);
    // Glowing corner torch braziers
    s.rect(4, 12, 4, 5, PAL.iron[2], 225);
    s.rect(5, 11, 2, 3, accent, 255);
    s.rect(28, 12, 4, 5, PAL.iron[2], 225);
    s.rect(29, 11, 2, 3, accent, 255);
    // Recessed arrow slit & arched doorway
    s.rect(16, 21, 4, 6, PAL.stone[0], 115);
    s.rect(14, 32, 8, 10, PAL.bark[1], 125);
    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, key, s, true, 2.3);
  };
  makeTowerBase('tower_1', PAL.bark[3], PAL.bark[5], PAL.fire[3]);
  makeTowerBase('tower_tower_crossbow_2', PAL.stone[2], PAL.stone[5], PAL.fire[3]);
  makeTowerBase('tower_tower_crossbow_3', PAL.iron[2], PAL.iron[4], PAL.fire[4]);
  makeTowerBase('tower_tower_mortar_2', PAL.stone[2], PAL.roof[4], PAL.fire[2]);
  makeTowerBase('tower_tower_mortar_3', PAL.iron[1], PAL.roof[3], PAL.fire[4]);
  makeTowerBase('tower_ruin', PAL.stone[1], PAL.stone[2], PAL.stone[3], true);

  // 16 pre-baked directional pixel turret sprites (26x26)
  const turretVariants = [
    { prefix: 'turret_crossbow', barrel: PAL.bark[5], tip: PAL.iron[5], isMortar: false },
    { prefix: 'turret_fire', barrel: PAL.iron[3], tip: PAL.fire[4], isMortar: false },
    { prefix: 'turret_mortar', barrel: PAL.iron[2], tip: PAL.fire[3], isMortar: true },
  ] as const;

  for (const tv of turretVariants) {
    for (let dir = 0; dir < 16; dir++) {
      const ang = (dir / 16) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const px = -sin;
      const py = cos;
      const s = new PixelSurface(26, 26);
      const cx = 13;
      const cy = 13;
      s.dome(cx, cy, 5, 5, PAL.iron[2], 190, 240);
      if (tv.isMortar) {
        for (let t = -3; t <= 8; t++) {
          s.dome(cx + cos * t, cy + sin * t, 3.3, 3.3, tv.barrel, 195, 245);
        }
        s.dome(cx + cos * 8, cy + sin * 8, 2.6, 2.6, tv.tip, 240, 255);
      } else {
        s.line(cx - cos * 5, cy - sin * 5, cx + cos * 9, cy + sin * 9, tv.barrel, 225);
        s.line(cx + cos * 2 - px * 7, cy + sin * 2 - py * 7, cx + cos * 2 + px * 7, cy + sin * 2 + py * 7, PAL.iron[4], 235);
        s.rect(cx + cos * 8 - 1, cy + sin * 8 - 1, 3, 3, tv.tip, 255);
      }
      s.outline(PAL.pine[0]);
      registerPixelTexture(scene, `${tv.prefix}_${dir}`, s, true, 1.9);
    }
  }

  // Detailed Recessed Traps (46x32)
  const makeTrap = (key: string, style: 'lv1' | 'tar2' | 'tar3' | 'frost2' | 'frost3' | 'ruin') => {
    const s = new PixelSurface(46, 32);
    if (style === 'ruin') {
      s.rect(5, 5, 36, 22, PAL.stone[0], 90);
      s.rect(9, 9, 10, 6, PAL.stone[2], 135);
      s.rect(25, 15, 10, 6, PAL.stone[2], 135);
      registerPixelTexture(scene, key, s, true, 1.5);
      return;
    }
    const rim = style === 'lv1' ? PAL.bark[3] : style.startsWith('tar') ? PAL.stone[2] : PAL.frost[1];
    const fill = style === 'lv1' ? PAL.stone[0] : style.startsWith('tar') ? '#241010' : PAL.frost[0];
    s.rect(3, 3, 40, 26, rim, 155);
    s.rect(6, 6, 34, 20, fill, 90);

    if (style === 'lv1') {
      for (let x = 10; x <= 34; x += 8) {
        for (let y = 10; y <= 20; y += 8) {
          s.rect(x, y, 4, 4, PAL.iron[3], 210);
          s.rect(x + 1, y - 1, 2, 3, PAL.iron[5], 250);
        }
      }
    } else if (style.startsWith('tar')) {
      const glow = style === 'tar3' ? PAL.fire[3] : PAL.fire[2];
      s.dome(16, 16, 8, 6, PAL.fire[0], 135, 175);
      s.dome(30, 15, 7, 5, PAL.fire[1], 145, 195);
      s.rect(13, 13, 5, 3, glow, 245);
      s.rect(27, 16, 6, 3, glow, 245);
      if (style === 'tar3') s.rect(20, 11, 5, 3, PAL.fire[4], 255);
    } else {
      const crystal = style === 'frost3' ? PAL.frost[4] : PAL.frost[3];
      for (let x = 10; x <= 34; x += 8) {
        s.line(x, 8, x + 2, 22, PAL.frost[2], 200);
        s.rect(x, 12, 3, 5, crystal, 245);
        s.px(x + 1, 10, PAL.frost[4], 255);
      }
    }
    s.outline(PAL.pine[0]);
    registerPixelTexture(scene, key, s, true, 1.9);
  };
  makeTrap('trap_1', 'lv1');
  makeTrap('trap_trap_tar_2', 'tar2');
  makeTrap('trap_trap_tar_3', 'tar3');
  makeTrap('trap_trap_frost_2', 'frost2');
  makeTrap('trap_trap_frost_3', 'frost3');
  makeTrap('trap_ruin', 'ruin');
}

function buildWeaponTextures(scene: Phaser.Scene): void {
  const build = (id: WeaponId, draw: (s: PixelSurface) => void) => {
    const s = new PixelSurface(26, 26);
    draw(s);
    s.outline('#090c11');
    registerPixelTexture(scene, `weapon_${id}`, s, false);
  };

  build('rusty_hatchet', (s) => {
    s.line(5, 21, 18, 8, PAL.bark[4]);
    s.line(6, 21, 19, 8, PAL.bark[2]);
    s.rect(14, 4, 7, 9, PAL.iron[3]);
    s.rect(19, 4, 2, 9, PAL.iron[5]);
  });

  build('iron_woodcutter', (s) => {
    s.line(4, 22, 18, 8, PAL.bark[5]);
    s.rect(12, 3, 10, 11, PAL.iron[4]);
    s.rect(20, 3, 2, 11, '#6ef08f');
  });

  build('hunter_cleaver', (s) => {
    s.line(4, 22, 16, 10, PAL.bark[3]);
    s.rect(11, 3, 11, 12, PAL.iron[4]);
    s.rect(20, 3, 2, 12, PAL.crimson[3]);
    s.px(19, 5, PAL.crimson[4]);
  });

  build('twin_greataxe', (s) => {
    s.line(4, 22, 20, 6, PAL.bark[5]);
    s.rect(8, 3, 6, 13, '#4da8ff');
    s.rect(16, 6, 7, 13, '#4da8ff');
    s.rect(13, 8, 5, 5, PAL.iron[5]);
  });

  build('frost_battleaxe', (s) => {
    s.line(4, 22, 19, 7, PAL.frost[1]);
    s.dome(17, 9, 7.5, 7, PAL.frost[3]);
    s.rect(19, 4, 4, 10, PAL.frost[4]);
  });

  build('flame_greataxe', (s) => {
    s.line(4, 22, 19, 7, PAL.bark[1]);
    s.dome(17, 9, 7.5, 7, PAL.fire[2]);
    s.rect(18, 4, 4, 10, PAL.fire[3]);
    s.rect(20, 5, 2, 8, PAL.fire[4]);
  });

  build('thunder_halberd', (s) => {
    s.line(3, 23, 21, 5, PAL.iron[4]);
    s.line(18, 2, 23, 7, PAL.soul[5]);
    s.rect(13, 4, 7, 10, PAL.soul[4]);
    s.rect(20, 3, 2, 3, '#ffffff');
  });

  build('crimson_chainsaw', (s) => {
    s.rect(3, 14, 8, 7, PAL.crimson[2]);
    s.rect(4, 15, 4, 3, PAL.crimson[3]);
    s.rect(9, 7, 13, 7, PAL.iron[4]);
    for (let x = 10; x <= 21; x += 2) {
      s.px(x, 6, PAL.crimson[4]);
      s.px(x, 14, PAL.crimson[4]);
    }
  });

  build('sunburst_halberd', (s) => {
    s.line(3, 23, 21, 5, PAL.fire[2]);
    s.dome(16, 9, 8.5, 8, PAL.fire[3]);
    s.dome(17, 8, 5, 5, PAL.fire[4]);
    s.rect(20, 3, 3, 3, PAL.soul[5]);
  });
}

function buildEnemyTextures(scene: Phaser.Scene): void {
  const registerMob = (
    keyBase: string,
    w: number,
    h: number,
    drawFrame: (s: PixelSurface, glow: PixelSurface, frame: number) => void,
  ) => {
    for (let f = 0; f < 2; f++) {
      const s = new PixelSurface(w, h);
      const glow = new PixelSurface(w, h);
      drawFrame(s, glow, f);
      s.outline(PAL.pine[0]);
      registerPixelTexture(scene, `${keyBase}_${f}`, s, true, 2.0);
      registerPixelTexture(scene, `${keyBase}_glow_${f}`, glow, false);
    }
  };

  // Walker (22x28): ragged tunic, hunched shoulders, outstretched grasping hands
  registerMob('enemy_walker', 22, 28, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(11, 25, 6, 2.2, 0.42);
    s.rect(7, 20 + f, 3, 5, PAL.stone[1], 145);
    s.rect(12, 21 - f, 3, 5, PAL.stone[1], 145);
    // Torn tattered tunic
    s.rect(6, 11 + b, 10, 10, PAL.bark[2], 185);
    s.rect(7, 12 + b, 8, 8, PAL.rot[2], 195);
    // Outstretched zombie arms
    s.rect(3, 13 + b, 4, 3, PAL.rot[3], 200);
    s.rect(15, 13 + b, 4, 3, PAL.rot[3], 200);
    // Gaunt skull-tinted head
    s.dome(11, 7 + b, 5, 4.5, PAL.rot[3], 200, 240);
    s.rect(9, 4 + b, 4, 2, PAL.rot[4], 245);
    glow.px(9, 7 + b, PAL.crimson[3], 255);
    glow.px(12, 7 + b, PAL.crimson[3], 255);
  });

  // Runner (24x26): feral forward-lunging sprinter
  registerMob('enemy_runner', 24, 26, (s, glow, f) => {
    const lean = f === 1 ? 2 : 0;
    s.shadowOval(12, 23, 7, 2.2, 0.42);
    s.rect(5 + lean, 18, 3, 5, PAL.crimson[1], 150);
    s.rect(15 - lean, 18, 3, 5, PAL.crimson[1], 150);
    s.rect(6, 10, 12, 8, PAL.rot[2], 190);
    s.rect(16 + lean, 12, 4, 3, PAL.crimson[3], 205); // bloodied claws
    s.dome(14 + lean, 7, 4.5, 4, PAL.rot[4], 205, 245);
    glow.rect(14 + lean, 6, 2, 1, PAL.crimson[4], 255);
  });

  // Brute Wall-Breaker (38x44): armored siege ogre with spiked battering maul
  registerMob('enemy_brute', 38, 44, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(19, 40, 13, 4, 0.48);
    s.rect(9, 29 + f, 6, 11, PAL.iron[1], 175);
    s.rect(23, 30 - f, 6, 11, PAL.iron[1], 175);
    s.dome(19, 20 + b, 13, 12, PAL.rot[1], 180, 235);
    // Rusted riveted steel pauldrons
    s.rect(7, 12 + b, 10, 8, PAL.iron[3], 225);
    s.rect(21, 12 + b, 10, 8, PAL.iron[3], 225);
    s.dome(19, 10 + b, 6, 5.5, PAL.rot[3], 205, 245);
    // Massive spiked iron-bound maul
    s.rect(29, 15 + b, 5, 20, PAL.bark[3], 215);
    s.rect(27, 29 + b, 9, 7, PAL.iron[4], 245);
    glow.rect(16, 9 + b, 2, 2, PAL.crimson[3], 255);
    glow.rect(20, 9 + b, 2, 2, PAL.crimson[3], 255);
  });

  // Spitter (24x30): glowing translucent toxic blister sac
  registerMob('enemy_spitter', 24, 30, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(12, 27, 7, 2.3, 0.42);
    s.rect(7, 22, 3, 5, PAL.rot[1], 145);
    s.rect(14, 22, 3, 5, PAL.rot[1], 145);
    s.dome(12, 16 + b, 7.5, 7, PAL.acid[1], 195, 240);
    s.dome(12, 8 + b, 5, 4.5, PAL.rot[3], 200, 240);
    glow.dome(12, 16 + b, 5, 4.5, PAL.acid[2], 240, 255);
    glow.px(10, 8 + b, PAL.acid[3], 255);
    glow.px(13, 8 + b, PAL.acid[3], 255);
  });

  // Torch-Extinguisher Shaman (26x34): hooded bone-masked necromancer
  registerMob('enemy_shaman', 26, 34, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(13, 31, 7, 2.3, 0.42);
    s.rect(7, 14 + b, 12, 16, PAL.soul[0], 175);
    s.rect(8, 15 + b, 10, 14, PAL.soul[2], 205);
    s.dome(13, 9 + b, 5.5, 5, PAL.soul[1], 205, 245);
    // Bone skull mask
    s.rect(10, 8 + b, 6, 4, PAL.stone[6], 235);
    // Glowing staff
    s.line(21, 6 + b, 21, 29, PAL.bark[4], 205);
    glow.dome(21, 6 + b, 3.5, 3.5, PAL.soul[4], 245, 255);
    glow.px(11, 9 + b, PAL.soul[5], 255);
    glow.px(14, 9 + b, PAL.soul[5], 255);
  });

  // Mist Stalker (28x24): obsidian shadow predator
  registerMob('enemy_stalker', 28, 24, (s, glow, f) => {
    const lunge = f === 1 ? 2 : 0;
    s.shadowOval(14, 21, 9, 2.4, 0.45);
    s.dome(13, 14, 9, 5, '#121622', 180, 230);
    s.rect(5, 15 - f, 4, 5, '#1f2638', 170);
    s.rect(17, 15 + f, 4, 5, '#1f2638', 170);
    s.dome(19 + lunge, 10, 5, 4, '#1b2030', 200, 240);
    glow.rect(18 + lunge, 9, 2, 1, PAL.crimson[4], 255);
    glow.rect(21 + lunge, 9, 2, 1, PAL.crimson[4], 255);
  });

  // Shadow Soul Totem (30x42)
  registerMob('enemy_totem', 30, 42, (s, glow, f) => {
    const hover = f === 1 ? -1 : 0;
    s.shadowOval(15, 38, 10, 3.5, 0.46);
    s.rect(8, 14 + hover, 14, 24, PAL.iron[1], 190);
    s.rect(10, 12 + hover, 10, 26, PAL.soul[1], 220);
    glow.dome(15, 9 + hover, 5, 5, PAL.soul[4], 245, 255);
    glow.rect(13, 19 + hover, 4, 10, PAL.soul[5], 255);
  });

  // Day 4 Mid-Boss: Plague Treant Colossus (64x72)
  registerMob('enemy_boss_treant', 64, 72, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(32, 66, 23, 6, 0.52);
    s.rect(13, 46 + f * 2, 11, 20, PAL.bark[1], 190);
    s.rect(40, 48 - f * 2, 11, 20, PAL.bark[1], 190);
    s.dome(32, 32 + b, 21, 18, PAL.bark[2], 190, 245);
    s.dome(16, 20 + b, 11, 9, PAL.pine[2], 210, 245);
    s.dome(48, 20 + b, 11, 9, PAL.pine[2], 210, 245);
    s.dome(32, 13 + b, 15, 9, PAL.pine[4], 220, 255);
    // Antler deadwood horns
    s.line(22, 12 + b, 12, 3 + b, PAL.bark[5], 245);
    s.line(42, 12 + b, 52, 3 + b, PAL.bark[5], 245);
    glow.rect(23, 24 + b, 5, 3, PAL.fire[3], 255);
    glow.rect(36, 24 + b, 5, 3, PAL.fire[3], 255);
    glow.dome(32, 38 + b, 6, 6, PAL.acid[2], 245, 255);
  });

  // Day 7 Final Boss: Horned Lich King (68x78)
  registerMob('enemy_boss_king', 68, 78, (s, glow, f) => {
    const b = f === 1 ? -1 : 0;
    s.shadowOval(34, 72, 24, 6.5, 0.55);
    s.rect(13, 28 + b, 42, 42, PAL.crimson[0], 170);
    s.rect(16, 30 + b, 36, 38, PAL.crimson[1], 195);
    s.rect(20, 25 + b, 28, 32, PAL.iron[1], 220);
    s.rect(14, 23 + b, 12, 11, PAL.iron[4], 245);
    s.rect(42, 23 + b, 12, 11, PAL.iron[4], 245);
    // Skull helm & massive curved bone crown
    s.dome(34, 17 + b, 9.5, 8.5, PAL.stone[6], 230, 255);
    s.line(25, 13 + b, 14, 2 + b, PAL.stone[6], 250);
    s.line(26, 14 + b, 17, 4 + b, PAL.stone[5], 245);
    s.line(43, 13 + b, 54, 2 + b, PAL.stone[6], 250);
    s.line(42, 14 + b, 51, 4 + b, PAL.stone[5], 245);
    // Massive crimson runeblade
    s.rect(54, 10 + b, 7, 50, PAL.iron[4], 240);
    s.rect(56, 13 + b, 3, 42, PAL.crimson[3], 255);
    glow.rect(28, 16 + b, 4, 2, PAL.crimson[4], 255);
    glow.rect(36, 16 + b, 4, 2, PAL.crimson[4], 255);
    glow.dome(34, 37 + b, 5, 5, PAL.crimson[3], 250, 255);
    glow.rect(56, 13 + b, 3, 40, PAL.crimson[3], 255);
  });
}

function buildDropsAndFxTextures(scene: Phaser.Scene): void {
  // Wood chunk (12x9)
  const wood = new PixelSurface(12, 9);
  wood.rect(1, 2, 10, 5, PAL.bark[4], 195);
  wood.rect(2, 2, 8, 2, PAL.bark[6], 235);
  wood.outline(PAL.bark[0]);
  registerPixelTexture(scene, 'drop_wood', wood, false);

  // Soul Ember wisp (12x12)
  const soul = new PixelSurface(12, 12);
  soul.dome(6, 6, 4.5, 4.5, PAL.soul[3]);
  soul.dome(6, 6, 2.5, 2.5, PAL.soul[5]);
  registerPixelTexture(scene, 'drop_soul', soul, false);

  // Heal orb (12x12)
  const heal = new PixelSurface(12, 12);
  heal.dome(6, 6, 4.5, 4.5, PAL.crimson[2]);
  heal.rect(5, 3, 2, 6, '#ffffff');
  heal.rect(3, 5, 6, 2, '#ffffff');
  registerPixelTexture(scene, 'drop_heal', heal, false);

  // Projectiles
  const arrow = new PixelSurface(14, 5);
  arrow.rect(1, 2, 10, 1, PAL.bark[5]);
  arrow.rect(10, 1, 3, 3, PAL.iron[5]);
  registerPixelTexture(scene, 'proj_arrow', arrow, false);

  const farrow = new PixelSurface(16, 7);
  farrow.rect(1, 3, 11, 1, PAL.fire[2]);
  farrow.dome(11, 3, 3.5, 2.5, PAL.fire[4]);
  registerPixelTexture(scene, 'proj_fire_arrow', farrow, false);

  const mortar = new PixelSurface(12, 12);
  mortar.dome(6, 6, 4.5, 4.5, PAL.iron[1]);
  mortar.rect(5, 1, 3, 3, PAL.fire[4]);
  registerPixelTexture(scene, 'proj_mortar', mortar, false);

  const acid = new PixelSurface(12, 12);
  acid.dome(6, 6, 4.5, 4.5, PAL.acid[2]);
  acid.px(5, 5, PAL.acid[3]);
  registerPixelTexture(scene, 'proj_acid', acid, false);

  const dawn = new PixelSurface(16, 16);
  dawn.dome(8, 8, 6.5, 6.5, PAL.fire[3]);
  dawn.dome(8, 8, 3.8, 3.8, PAL.fire[4]);
  registerPixelTexture(scene, 'proj_dawn_shell', dawn, false);

  const ice = new PixelSurface(12, 6);
  ice.rect(1, 2, 9, 2, PAL.frost[3]);
  ice.rect(7, 1, 4, 4, PAL.frost[4]);
  registerPixelTexture(scene, 'proj_ice_shard', ice, false);

  // 2x2 crisp pixel particle
  const px = new PixelSurface(2, 2);
  px.rect(0, 0, 2, 2, '#ffffff');
  registerPixelTexture(scene, 'fx_px', px, false);

  // Smooth multi-step pixel radial bloom halo (96x96)
  const glow = new PixelSurface(96, 96);
  const gCtx = glow.ctx;
  const rings = [
    { r: 44, a: 0.04 },
    { r: 34, a: 0.07 },
    { r: 24, a: 0.11 },
    { r: 15, a: 0.16 },
    { r: 8, a: 0.24 },
  ];
  for (const ring of rings) {
    gCtx.fillStyle = `rgba(255, 212, 128, ${ring.a})`;
    for (let y = 48 - ring.r; y <= 48 + ring.r; y += 2) {
      for (let x = 48 - ring.r; x <= 48 + ring.r; x += 2) {
        if (Math.hypot(x - 48, y - 48) <= ring.r) gCtx.fillRect(x, y, 2, 2);
      }
    }
  }
  registerPixelTexture(scene, 'fx_glow', glow, false);
}

export function generateAllPixelAssets(scene: Phaser.Scene): void {
  buildGroundAndClearingTextures(scene);
  buildWorldProps(scene);
  buildTreeTextures(scene);
  buildPlayerTextures(scene);
  buildKeepAndFireTextures(scene);
  buildDefenseTextures(scene);
  buildWeaponTextures(scene);
  buildEnemyTextures(scene);
  buildDropsAndFxTextures(scene);
}
