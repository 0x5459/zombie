import Phaser from 'phaser';
import { WEAPONS } from '../config/weapons';

/**
 * High-DPI (2x Retina oversampled) stylized 3/4 top-down storybook 2D sprite factory.
 * Every sprite is authored at 2x pixel density (displayed at scale 0.5) with consistent
 * warm ink outlines (#1a130e), top-left warm lighting, soft grounded shadows, wood grain,
 * stone masonry, and clear 3/4 silhouettes.
 */

const INK = '#1a130e';

function drawCanvas2x(
  scene: Phaser.Scene,
  key: string,
  logicalW: number,
  logicalH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  if (scene.textures.exists(key)) return;
  const scale = 2;
  const tex = scene.textures.createCanvas(key, logicalW * scale, logicalH * scale);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, logicalW * scale, logicalH * scale);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx, logicalW, logicalH);
  ctx.restore();
  tex.refresh();
}

function hex(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

function drawOutlinedCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient,
  lineWidth = 2
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawOutlinedRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  lineWidth = 2
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function buildAllTextures(scene: Phaser.Scene): void {
  buildParticlesAndLight(scene);
  buildGroundAndForestTextures(scene);
  buildHeroAndWeapons(scene);
  buildBaseAndDefenseTextures(scene);
  buildZombieTextures(scene);
  buildPickupAndProjectileTextures(scene);
}

function buildParticlesAndLight(scene: Phaser.Scene): void {
  drawCanvas2x(scene, 'light_mask', 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.84)');
    g.addColorStop(0.76, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  drawCanvas2x(scene, 'warm_glow', 96, 96, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,212,128,0.68)');
    g.addColorStop(0.42, 'rgba(245,148,54,0.28)');
    g.addColorStop(1, 'rgba(235,100,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  drawCanvas2x(scene, 'p_circle', 12, 12, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(6, 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  drawCanvas2x(scene, 'p_chip', 14, 10, (ctx) => {
    drawOutlinedRoundRect(ctx, 1.5, 2, 11, 6, 2, '#d89b5a', 1.2);
    ctx.fillStyle = '#f2c78e';
    ctx.fillRect(3, 3, 7, 1.5);
  });
}

function buildGroundAndForestTextures(scene: Phaser.Scene): void {
  // Rich mossy woodland floor tile
  drawCanvas2x(scene, 'ground_grass', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#253827';
    ctx.fillRect(0, 0, w, h);

    // Organic moss patches
    const blobs: Array<[number, number, number, string]> = [
      [24, 30, 26, '#2b412d'],
      [92, 28, 22, '#203122'],
      [62, 86, 30, '#2c442f'],
      [112, 104, 20, '#213323'],
      [18, 106, 18, '#293e2b'],
    ];
    for (const [x, y, r, c] of blobs) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small clover/grass tufts & tiny pebbles
    ctx.strokeStyle = 'rgba(128, 178, 110, 0.28)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const gx = (i * 39 + 11) % w;
      const gy = (i * 57 + 7) % h;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2.5, gy - 5);
      ctx.moveTo(gx + 1, gy);
      ctx.lineTo(gx + 3.5, gy - 4.5);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(20, 28, 20, 0.35)';
    for (const [px, py, r] of [
      [38, 64, 2.2],
      [96, 74, 1.8],
      [74, 22, 2],
    ]) {
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.7, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 3/4 Stylized Pine Tree (Inner Ring)
  drawCanvas2x(scene, 'tree_pine', 82, 104, (ctx) => {
    // Ground contact shadow
    ctx.fillStyle = 'rgba(10, 14, 10, 0.44)';
    ctx.beginPath();
    ctx.ellipse(42, 88, 25, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk with root flare
    const trunkG = ctx.createLinearGradient(34, 65, 48, 65);
    trunkG.addColorStop(0, '#784c2a');
    trunkG.addColorStop(1, '#4a2c16');
    ctx.fillStyle = trunkG;
    ctx.beginPath();
    ctx.moveTo(35, 62);
    ctx.lineTo(47, 62);
    ctx.lineTo(50, 88);
    ctx.quadraticCurveTo(41, 92, 32, 88);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Three overlapping stylized evergreen tiers
    const tiers = [
      { y: 72, w: 32, h: 30, dark: '#1a422b', mid: '#255c3b', hi: '#3a7d50' },
      { y: 52, w: 26, h: 28, dark: '#1f4f33', mid: '#2d6e46', hi: '#46945d' },
      { y: 34, w: 19, h: 26, dark: '#27613e', mid: '#388552', hi: '#5bb370' },
    ];
    for (const t of tiers) {
      const grad = ctx.createLinearGradient(41 - t.w, t.y - t.h, 41 + t.w, t.y);
      grad.addColorStop(0, t.hi);
      grad.addColorStop(0.55, t.mid);
      grad.addColorStop(1, t.dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(41, t.y - t.h);
      ctx.quadraticCurveTo(41 + t.w * 0.55, t.y - t.h * 0.4, 41 + t.w, t.y);
      ctx.quadraticCurveTo(41 + t.w * 0.5, t.y + 7, 41 + t.w * 0.25, t.y + 3);
      ctx.quadraticCurveTo(41, t.y + 9, 41 - t.w * 0.25, t.y + 3);
      ctx.quadraticCurveTo(41 - t.w * 0.5, t.y + 7, 41 - t.w, t.y);
      ctx.quadraticCurveTo(41 - t.w * 0.55, t.y - t.h * 0.4, 41, t.y - t.h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }
  });

  // 3/4 Stout Woodland Oak (Middle Ring)
  drawCanvas2x(scene, 'tree_oak', 102, 114, (ctx) => {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.46)';
    ctx.beginPath();
    ctx.ellipse(52, 96, 33, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick gnarled trunk
    const trunkG = ctx.createLinearGradient(40, 68, 62, 68);
    trunkG.addColorStop(0, '#855530');
    trunkG.addColorStop(0.6, '#5c381d');
    trunkG.addColorStop(1, '#3d2411');
    ctx.fillStyle = trunkG;
    ctx.beginPath();
    ctx.moveTo(43, 62);
    ctx.lineTo(59, 62);
    ctx.quadraticCurveTo(61, 82, 67, 94);
    ctx.quadraticCurveTo(51, 100, 35, 94);
    ctx.quadraticCurveTo(41, 82, 43, 62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Crown silhouette shadow base
    const lobes: Array<[number, number, number, string]> = [
      [30, 56, 20, '#244726'],
      [72, 56, 20, '#1e3c20'],
      [51, 60, 24, '#2a522b'],
      [34, 42, 21, '#366934'],
      [68, 43, 20, '#2c592c'],
      [51, 34, 24, '#44803d'],
    ];
    for (const [x, y, r, c] of lobes) {
      drawOutlinedCircle(ctx, x, y, r, c, 2.2);
    }
    // Inner warm leaf highlights (no outline so canopy merges organically)
    const hi: Array<[number, number, number, string]> = [
      [36, 38, 15, '#4d8c43'],
      [52, 32, 18, '#5ca34d'],
      [44, 28, 11, '#7fc261'],
      [64, 42, 13, '#3d7438'],
      [50, 52, 16, '#366833'],
    ];
    for (const [x, y, r, c] of hi) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 3/4 Ancient Spirit Tree (Outer Ring - Golden Gilded Canopy & Rune Bark)
  drawCanvas2x(scene, 'tree_ancient', 124, 136, (ctx) => {
    const aura = ctx.createRadialGradient(62, 64, 14, 62, 64, 60);
    aura.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, 124, 136);

    ctx.fillStyle = 'rgba(10, 14, 10, 0.5)';
    ctx.beginPath();
    ctx.ellipse(63, 116, 40, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale silver-oak gnarled trunk with glowing golden sigil
    const trunkG = ctx.createLinearGradient(44, 80, 80, 80);
    trunkG.addColorStop(0, '#9c8c7c');
    trunkG.addColorStop(0.6, '#6e6054');
    trunkG.addColorStop(1, '#4a4038');
    ctx.fillStyle = trunkG;
    ctx.beginPath();
    ctx.moveTo(50, 72);
    ctx.lineTo(74, 72);
    ctx.quadraticCurveTo(78, 98, 86, 114);
    ctx.quadraticCurveTo(62, 122, 38, 114);
    ctx.quadraticCurveTo(46, 98, 50, 72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Glowing rune carved into trunk
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(62, 82);
    ctx.lineTo(62, 104);
    ctx.moveTo(55, 90);
    ctx.lineTo(62, 84);
    ctx.lineTo(69, 90);
    ctx.stroke();

    // Golden-amber layered spirit crown
    const lobes: Array<[number, number, number, string]> = [
      [34, 64, 24, '#784e16'],
      [90, 64, 24, '#6b4312'],
      [62, 68, 28, '#8a5a19'],
      [40, 46, 24, '#b87c1e'],
      [84, 46, 24, '#a66d19'],
      [62, 36, 28, '#d99a26'],
    ];
    for (const [x, y, r, c] of lobes) {
      drawOutlinedCircle(ctx, x, y, r, c, 2.3);
    }
    const hi: Array<[number, number, number, string]> = [
      [44, 42, 17, '#e5ac2e'],
      [62, 34, 21, '#f5c23b'],
      [54, 28, 12, '#fef08a'],
      [78, 44, 15, '#d19222'],
      [62, 56, 18, '#b5791c'],
    ];
    for (const [x, y, r, c] of hi) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Detailed wood stumps with roots & tree rings
  const stumps: Array<[string, number, string]> = [
    ['stump_pine', 12, '#d9ab73'],
    ['stump_oak', 15, '#c9965c'],
    ['stump_ancient', 18, '#f0c56e'],
  ];
  for (const [key, r, topCol] of stumps) {
    drawCanvas2x(scene, key, 48, 42, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(25, 29, r + 5, r * 0.55 + 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c381c';
      ctx.beginPath();
      ctx.moveTo(24 - r, 20);
      ctx.lineTo(24 + r, 20);
      ctx.lineTo(24 + r + 3, 29);
      ctx.quadraticCurveTo(24, 34, 24 - r - 3, 29);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.ellipse(24, 20, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(92,56,28,0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(24, 20, r * 0.55, r * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
}

function buildHeroAndWeapons(scene: Phaser.Scene): void {
  // Upright 3/4 Woodsman Guardian (faces RIGHT by default; flips horizontally when moving left)
  drawCanvas2x(scene, 'hero_body', 64, 74, (ctx) => {
    // Contact shadow
    ctx.fillStyle = 'rgba(10, 12, 10, 0.45)';
    ctx.beginPath();
    ctx.ellipse(32, 65, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    drawOutlinedRoundRect(ctx, 21, 55, 9, 10, 3, '#3b2618', 2);
    drawOutlinedRoundRect(ctx, 33, 55, 9, 10, 3, '#4c3220', 2);

    // Ranger Cloak trailing slightly behind (left)
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.moveTo(24, 32);
    ctx.quadraticCurveTo(11, 44, 14, 58);
    ctx.lineTo(29, 56);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Torso: rugged flannel & leather breastplate/belt
    const tunicG = ctx.createLinearGradient(20, 31, 44, 56);
    tunicG.addColorStop(0, '#b45309');
    tunicG.addColorStop(1, '#78350f');
    drawOutlinedRoundRect(ctx, 20, 32, 24, 25, 8, tunicG, 2.1);

    // Leather cross-strap & belt with brass buckle
    ctx.fillStyle = '#3f2818';
    ctx.fillRect(21, 47, 22, 5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(21, 47, 22, 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(31, 47.5, 5, 4);

    // Fur-trimmed shoulder mantle
    const furG = ctx.createLinearGradient(18, 28, 46, 38);
    furG.addColorStop(0, '#e7d5b8');
    furG.addColorStop(1, '#a89274');
    drawOutlinedRoundRect(ctx, 17, 29, 30, 10, 5, furG, 2);

    // Glowing brass hip lantern (left hip)
    ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
    ctx.beginPath();
    ctx.arc(17, 50, 8, 0, Math.PI * 2);
    ctx.fill();
    drawOutlinedRoundRect(ctx, 14, 46, 6, 8, 2, '#fef08a', 1.6);

    // Head
    drawOutlinedCircle(ctx, 33, 22, 12.5, '#f4cca4', 2.2);

    // Rugged beard / jaw shading
    ctx.fillStyle = '#5c3820';
    ctx.beginPath();
    ctx.arc(34, 24, 11.2, 0.15, Math.PI * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Expressive eyes + eyebrows looking right
    ctx.fillStyle = '#18120e';
    ctx.beginPath();
    ctx.arc(36, 20.5, 1.9, 0, Math.PI * 2);
    ctx.arc(41.5, 20.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(36.3, 19.3, 1.1, 1.1);
    ctx.fillRect(41.8, 19.3, 1.1, 1.1);

    // Knit winter woodsman cap / leather hood
    const capG = ctx.createLinearGradient(20, 7, 45, 20);
    capG.addColorStop(0, '#b91c1c');
    capG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.arc(32, 17, 13, Math.PI * 0.98, Math.PI * 2.02);
    ctx.quadraticCurveTo(32, 14, 19, 17);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // Fur rim on cap
    drawOutlinedRoundRect(ctx, 19, 13, 27, 5.5, 3, '#ede0cc', 1.8);

    // Front gloved hand
    drawOutlinedCircle(ctx, 43, 42, 4.5, '#4a3120', 1.8);
  });

  // Detailed 2x Weapons (hand-inked metallic blades, wood grain handles, glowing runes on high rarity)
  for (const w of Object.values(WEAPONS)) {
    drawCanvas2x(scene, w.textureKey, 66, 44, (ctx) => {
      const blade = hex(w.bladeColor);
      const handle = hex(w.handleColor);
      const slash = hex(w.slashColor);

      // Handle shaft with leather grip wrap
      drawOutlinedRoundRect(ctx, 6, 19, 44, 6, 3, handle, 2);
      ctx.fillStyle = '#3b2416';
      ctx.fillRect(11, 19.5, 12, 5);
      // Brass pommel & collar
      drawOutlinedCircle(ctx, 6, 22, 4, '#d4a253', 1.8);
      drawOutlinedRoundRect(ctx, 37, 18, 6, 8, 2, '#c89b4b', 1.6);

      if (w.id === 'crimson_chainsaw') {
        drawOutlinedRoundRect(ctx, 10, 13, 18, 18, 4, '#9f1239', 2);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(13, 16, 10, 4);
        drawOutlinedRoundRect(ctx, 27, 16, 34, 12, 6, '#e2e8f0', 2);
        // Serrated glowing teeth
        ctx.fillStyle = '#f43f5e';
        for (let tx = 30; tx <= 56; tx += 6) {
          ctx.fillRect(tx, 13.5, 3, 3);
          ctx.fillRect(tx + 2, 27.5, 3, 3);
        }
      } else if (w.id === 'twin_battleaxe' || w.id === 'solar_godaxe' || w.id === 'inferno_greataxe') {
        const bg = ctx.createLinearGradient(36, 4, 58, 40);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.35, blade);
        bg.addColorStop(1, slash);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(39, 22);
        ctx.quadraticCurveTo(45, 4, 57, 6);
        ctx.quadraticCurveTo(51, 22, 57, 38);
        ctx.quadraticCurveTo(45, 40, 39, 22);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Spear finial tip
        ctx.fillStyle = slash;
        ctx.beginPath();
        ctx.moveTo(49, 17);
        ctx.lineTo(63, 22);
        ctx.lineTo(49, 27);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Center gem/rune
        drawOutlinedCircle(ctx, 45, 22, 3.8, w.rarity === 5 ? '#fef08a' : slash, 1.5);
      } else if (w.id === 'thunder_halberd') {
        ctx.fillStyle = blade;
        ctx.beginPath();
        ctx.moveTo(38, 20);
        ctx.quadraticCurveTo(47, 3, 56, 7);
        ctx.lineTo(52, 20);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        ctx.fillStyle = slash;
        ctx.beginPath();
        ctx.moveTo(47, 16);
        ctx.lineTo(64, 22);
        ctx.lineTo(47, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Classic curved bearded lumber axe
        const bg = ctx.createLinearGradient(36, 5, 56, 26);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.45, blade);
        bg.addColorStop(1, slash);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(37, 19);
        ctx.quadraticCurveTo(46, 4, 56, 7);
        ctx.quadraticCurveTo(54, 21, 44, 24);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // Sharp edge highlight
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(54, 8);
        ctx.quadraticCurveTo(53, 16, 47, 21);
        ctx.stroke();
      }
    });
  }
}

function buildBaseAndDefenseTextures(scene: Phaser.Scene): void {
  // =========================================================================
  // CENTER BASE (3/4 Cozy Timber Cabin -> Fortified Keep -> Sacred Citadel!)
  // =========================================================================
  for (let lv = 1; lv <= 3; lv++) {
    drawCanvas2x(scene, `base_lv${lv}`, 160, 168, (ctx) => {
      // Ground shadow under building + hearth
      ctx.fillStyle = 'rgba(8, 10, 8, 0.48)';
      ctx.beginPath();
      ctx.ellipse(80, 118, 58 + lv * 4, 34 + lv * 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone foundation plaza ring
      const baseR = 54 + lv * 4;
      const stoneG = ctx.createRadialGradient(74, 96, 12, 80, 102, baseR);
      stoneG.addColorStop(0, lv === 3 ? '#7c7468' : '#6b655c');
      stoneG.addColorStop(1, '#443f39');
      ctx.fillStyle = stoneG;
      ctx.beginPath();
      ctx.ellipse(80, 102, baseR, baseR * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Stone block joints on foundation
      ctx.strokeStyle = 'rgba(26, 19, 14, 0.42)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(80 + Math.cos(a) * (baseR - 14), 102 + Math.sin(a) * (baseR - 14) * 0.72);
        ctx.lineTo(80 + Math.cos(a) * baseR, 102 + Math.sin(a) * baseR * 0.72);
        ctx.stroke();
      }

      // Main Timber / Stone Cabin Keep (sits on back-center of dais, hearth burns in front!)
      const wallW = lv === 1 ? 74 : lv === 2 ? 86 : 96;
      const wallH = lv === 1 ? 36 : lv === 2 ? 42 : 46;
      const wx = 80 - wallW / 2;
      const wy = 92 - wallH;

      // Side corner mini-turrets on Lv3
      if (lv === 3) {
        for (const tx of [wx - 6, wx + wallW - 14]) {
          drawOutlinedRoundRect(ctx, tx, wy - 6, 20, wallH + 8, 4, '#5c5852', 2.2);
          // Turret pointed roof
          ctx.fillStyle = '#991b1b';
          ctx.beginPath();
          ctx.moveTo(tx - 3, wy - 5);
          ctx.lineTo(tx + 10, wy - 24);
          ctx.lineTo(tx + 23, wy - 5);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Cabin / Keep front wall
      const wallGrad = ctx.createLinearGradient(wx, wy, wx, wy + wallH);
      if (lv === 1) {
        wallGrad.addColorStop(0, '#8c5a30');
        wallGrad.addColorStop(1, '#5e391c');
      } else if (lv === 2) {
        wallGrad.addColorStop(0, '#78716c');
        wallGrad.addColorStop(1, '#4b4744');
      } else {
        wallGrad.addColorStop(0, '#857d73');
        wallGrad.addColorStop(1, '#524c46');
      }
      drawOutlinedRoundRect(ctx, wx, wy, wallW, wallH, 5, wallGrad, 2.4);

      // Horizontal log plank lines (Lv1) or stone bricks + timber beams (Lv2-3)
      ctx.strokeStyle = 'rgba(26, 19, 14, 0.45)';
      ctx.lineWidth = 1.6;
      for (let py = wy + 9; py < wy + wallH - 3; py += 9) {
        ctx.beginPath();
        ctx.moveTo(wx + 2, py);
        ctx.lineTo(wx + wallW - 2, py);
        ctx.stroke();
      }
      if (lv >= 2) {
        // Vertical timber brace pillars
        ctx.fillStyle = '#5c381c';
        ctx.fillRect(wx + 4, wy + 1, 7, wallH - 2);
        ctx.fillRect(wx + wallW - 11, wy + 1, 7, wallH - 2);
      }

      // Arched Oak Door + Glowing Warm Windows!
      drawOutlinedRoundRect(ctx, 72, wy + wallH - 22, 16, 22, 5, '#472a14', 2);
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(84, wy + wallH - 10, 1.8, 0, Math.PI * 2);
      ctx.fill();

      for (const winX of [wx + 13, wx + wallW - 25]) {
        drawOutlinedRoundRect(ctx, winX, wy + 11, 12, 13, 3, '#fde047', 1.8);
        ctx.strokeStyle = '#5c381c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(winX + 6, wy + 11);
        ctx.lineTo(winX + 6, wy + 24);
        ctx.moveTo(winX, wy + 17.5);
        ctx.lineTo(winX + 12, wy + 17.5);
        ctx.stroke();
      }

      // Stone Chimney (right side of roof)
      drawOutlinedRoundRect(ctx, wx + wallW - 22, wy - 36, 14, 24, 2, '#615b54', 2);
      drawOutlinedRoundRect(ctx, wx + wallW - 24, wy - 39, 18, 5, 2, '#78716c', 1.8);

      // Pitched Shingle Roof!
      const roofOverhang = 10;
      const roofPeakY = wy - (lv === 1 ? 30 : lv === 2 ? 36 : 42);
      const roofG = ctx.createLinearGradient(80, roofPeakY, 80, wy + 6);
      if (lv === 1) {
        roofG.addColorStop(0, '#9a4326');
        roofG.addColorStop(1, '#612512');
      } else if (lv === 2) {
        roofG.addColorStop(0, '#475569');
        roofG.addColorStop(1, '#1e293b');
      } else {
        roofG.addColorStop(0, '#b91c1c');
        roofG.addColorStop(1, '#7f1d1d');
      }
      ctx.fillStyle = roofG;
      ctx.beginPath();
      ctx.moveTo(wx - roofOverhang, wy + 5);
      ctx.lineTo(80, roofPeakY);
      ctx.lineTo(wx + wallW + roofOverhang, wy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Shingle ridge lines
      ctx.strokeStyle = 'rgba(255, 232, 196, 0.18)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i <= 3; i++) {
        const frac = i / 4;
        const yLine = roofPeakY + (wy + 5 - roofPeakY) * frac;
        const halfW = (wallW / 2 + roofOverhang) * frac;
        ctx.beginPath();
        ctx.moveTo(80 - halfW + 4, yLine);
        ctx.lineTo(80 + halfW - 4, yLine);
        ctx.stroke();
      }

      // Golden Roof Crest Banner on Lv2 & Lv3
      if (lv >= 2) {
        ctx.strokeStyle = '#d4a253';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(80, roofPeakY);
        ctx.lineTo(80, roofPeakY - 14);
        ctx.stroke();
        ctx.fillStyle = lv === 3 ? '#fbbf24' : '#e07a32';
        ctx.beginPath();
        ctx.moveTo(80, roofPeakY - 14);
        ctx.lineTo(95, roofPeakY - 10);
        ctx.lineTo(80, roofPeakY - 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Stone-ringed Campfire Pit right in front of the cabin door!
      const fx = 80;
      const fy = 122;
      ctx.fillStyle = '#29201a';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        drawOutlinedCircle(ctx, fx + Math.cos(a) * 16, fy + Math.sin(a) * 9.5, 4.4, '#8a8278', 1.5);
      }
      // Crossed firewood logs
      ctx.strokeStyle = '#5c3417';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(fx - 10, fy - 3);
      ctx.lineTo(fx + 10, fy + 4);
      ctx.moveTo(fx + 10, fy - 3);
      ctx.lineTo(fx - 10, fy + 4);
      ctx.stroke();

      // Layered Stylized Campfire Flame (animated overlay adds flicker in scene too!)
      const flScale = 0.9 + lv * 0.18;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(fx - 10 * flScale, fy + 2);
      ctx.quadraticCurveTo(fx - 11 * flScale, fy - 12 * flScale, fx, fy - 22 * flScale);
      ctx.quadraticCurveTo(fx + 11 * flScale, fy - 12 * flScale, fx + 10 * flScale, fy + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(fx - 5.5 * flScale, fy + 1);
      ctx.quadraticCurveTo(fx - 6 * flScale, fy - 7 * flScale, fx, fy - 14 * flScale);
      ctx.quadraticCurveTo(fx + 6 * flScale, fy - 7 * flScale, fx + 5.5 * flScale, fy + 1);
      ctx.closePath();
      ctx.fill();
    });
  }

  // =========================================================================
  // ARROW TOWERS (3/4 Architectural Watchtower Base + Separate Rotating Ballista!)
  // =========================================================================
  for (let lv = 1; lv <= 3; lv++) {
    drawCanvas2x(scene, `tower_lv${lv}`, 86, 102, (ctx) => {
      // Shadow
      ctx.fillStyle = 'rgba(8, 10, 8, 0.45)';
      ctx.beginPath();
      ctx.ellipse(44, 84, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 1) {
        // Wooden Trestle Watchtower Legs & X-Bracing
        drawOutlinedRoundRect(ctx, 21, 48, 8, 36, 2, '#6b4222', 2);
        drawOutlinedRoundRect(ctx, 57, 48, 8, 36, 2, '#543218', 2);
        ctx.strokeStyle = '#7c4d28';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(26, 54);
        ctx.lineTo(60, 78);
        ctx.moveTo(60, 54);
        ctx.lineTo(26, 78);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        // Fortified Masonry Tower Body (Lv2 stone-timber, Lv3 armored citadel tower)
        const bodyG = ctx.createLinearGradient(20, 44, 66, 84);
        bodyG.addColorStop(0, lv === 3 ? '#78716c' : '#64748b');
        bodyG.addColorStop(1, lv === 3 ? '#44403c' : '#334155');
        ctx.fillStyle = bodyG;
        ctx.beginPath();
        ctx.moveTo(22, 46);
        ctx.lineTo(64, 46);
        ctx.lineTo(69, 84);
        ctx.quadraticCurveTo(43, 91, 17, 84);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.3;
        ctx.stroke();

        // Stone arrow slit & masonry mortar
        ctx.strokeStyle = 'rgba(26,19,14,0.38)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(20, 58);
        ctx.lineTo(66, 58);
        ctx.moveTo(19, 71);
        ctx.lineTo(67, 71);
        ctx.stroke();
        drawOutlinedRoundRect(ctx, 40, 55, 6, 15, 2, '#18120e', 1.4);
      }

      // Upper Guard Platform & Parapet Battlements
      const deckGrad = ctx.createLinearGradient(14, 24, 72, 50);
      deckGrad.addColorStop(0, lv === 1 ? '#9c6637' : lv === 2 ? '#8793a3' : '#b45309');
      deckGrad.addColorStop(1, lv === 1 ? '#6e4421' : lv === 2 ? '#475569' : '#78350f');
      drawOutlinedRoundRect(ctx, 14, 30, 58, 22, 6, deckGrad, 2.3);

      // Platform top floor deck
      drawOutlinedRoundRect(ctx, 18, 22, 50, 22, 5, lv === 1 ? '#b8824c' : '#94a3b8', 2);

      // Corner Battlement Merlons + Torches
      const merlonCol = lv === 1 ? '#7d4e27' : lv === 2 ? '#cbd5e1' : '#f59e0b';
      for (const mx of [15, 38, 61]) {
        drawOutlinedRoundRect(ctx, mx, 42, 10, 10, 2, merlonCol, 1.8);
      }

      // Glowing corner brazier torches
      for (const bx of [20, 66]) {
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(bx, 25, lv === 3 ? 5.5 : 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(bx, 24, lv === 3 ? 3 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Separate Rotating Crossbow / Ballista Turret Head (pointing right = angle 0)
    drawCanvas2x(scene, `turret_head_lv${lv}`, 56, 46, (ctx) => {
      // Turret swivel base
      drawOutlinedCircle(ctx, 25, 23, 9, lv === 3 ? '#b45309' : '#5c381c', 2);

      // Crossbow prod arms (bow limbs)
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(32, 7);
      ctx.quadraticCurveTo(40, 23, 32, 39);
      ctx.stroke();
      ctx.strokeStyle = lv === 1 ? '#c28b4e' : lv === 2 ? '#cbd5e1' : '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Bowstring
      ctx.strokeStyle = '#f5efe6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(32, 8);
      ctx.lineTo(19, 23);
      ctx.lineTo(32, 38);
      ctx.stroke();

      // Ballista rail stock
      drawOutlinedRoundRect(ctx, 13, 19.5, 32, 7, 3, lv === 3 ? '#7c2d12' : '#784c28', 1.8);

      // Loaded bolt(s)
      const drawBolt = (yOff: number) => {
        ctx.strokeStyle = lv === 3 ? '#fb923c' : '#fde68a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(22, 23 + yOff);
        ctx.lineTo(48, 23 + yOff);
        ctx.stroke();
        ctx.fillStyle = lv === 3 ? '#fef08a' : '#ffffff';
        ctx.beginPath();
        ctx.moveTo(52, 23 + yOff);
        ctx.lineTo(45, 20 + yOff);
        ctx.lineTo(45, 26 + yOff);
        ctx.closePath();
        ctx.fill();
      };
      if (lv >= 2) {
        drawBolt(-3.2);
        drawBolt(3.2);
      } else {
        drawBolt(0);
      }
    });
  }

  // Tower ruin
  drawCanvas2x(scene, 'tower_ruin', 76, 70, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(38, 48, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    drawOutlinedRoundRect(ctx, 18, 34, 40, 16, 4, '#57534e', 2);
    // Splintered beams
    ctx.save();
    ctx.translate(38, 38);
    ctx.rotate(-0.35);
    drawOutlinedRoundRect(ctx, -20, -4, 34, 7, 2, '#6c4322', 1.8);
    ctx.rotate(0.75);
    drawOutlinedRoundRect(ctx, -16, -2, 30, 6, 2, '#573519', 1.8);
    ctx.restore();
  });

  // =========================================================================
  // DEFENSIVE WALLS (3/4 Sharpened Timber Palisades & Iron-Reinforced Bastions!)
  // =========================================================================
  for (let lv = 1; lv <= 3; lv++) {
    // Horizontal Wall (for North/South approaches)
    drawCanvas2x(scene, `wall_h_lv${lv}`, 118, 52, (ctx) => {
      ctx.fillStyle = 'rgba(8, 10, 8, 0.42)';
      ctx.beginPath();
      ctx.ellipse(59, 41, 54, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      if (lv === 3) {
        // Stone bastion core wall
        drawOutlinedRoundRect(ctx, 8, 15, 102, 27, 4, '#57534e', 2.3);
        ctx.strokeStyle = 'rgba(26,19,14,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(10, 28);
        ctx.lineTo(108, 28);
        for (let bx = 26; bx < 106; bx += 20) {
          ctx.moveTo(bx, 16);
          ctx.lineTo(bx, 28);
          ctx.moveTo(bx - 10, 28);
          ctx.lineTo(bx - 10, 41);
        }
        ctx.stroke();
        // Golden armored iron top cap + steel spikes
        drawOutlinedRoundRect(ctx, 6, 12, 106, 8, 3, '#b45309', 2);
        for (let sx = 16; sx <= 102; sx += 14) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(sx - 4, 12);
          ctx.lineTo(sx, 2);
          ctx.lineTo(sx + 4, 12);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      } else {
        // Pointed vertical timber palisade stakes!
        const posts = 8;
        const startX = 11;
        const step = 12.2;
        for (let i = 0; i < posts; i++) {
          const px = startX + i * step;
          const postG = ctx.createLinearGradient(px, 10, px + 11, 10);
          postG.addColorStop(0, lv === 2 ? '#8f6239' : '#a8703b');
          postG.addColorStop(1, '#543318');
          ctx.fillStyle = postG;
          ctx.beginPath();
          ctx.moveTo(px, 41);
          ctx.lineTo(px, 15);
          ctx.lineTo(px + 5.5, 6);
          ctx.lineTo(px + 11, 15);
          ctx.lineTo(px + 11, 41);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        // Horizontal bracing bar / iron straps
        const bandCol = lv === 2 ? '#94a3b8' : '#5e381a';
        drawOutlinedRoundRect(ctx, 8, 22, 102, 6.5, 2, bandCol, 1.8);
        drawOutlinedRoundRect(ctx, 8, 33, 102, 5.5, 2, bandCol, 1.8);

        if (lv === 2) {
          // Iron rivets & forward thorn spikes
          ctx.fillStyle = '#e2e8f0';
          for (let rx = 16; rx <= 102; rx += 14) {
            ctx.beginPath();
            ctx.moveTo(rx - 3, 22);
            ctx.lineTo(rx, 13);
            ctx.lineTo(rx + 3, 22);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
      }
    });

    // Vertical Wall (for East/West approaches — true 3/4 vertical stack of stakes, never sideways!)
    drawCanvas2x(scene, `wall_v_lv${lv}`, 44, 118, (ctx) => {
      ctx.fillStyle = 'rgba(8, 10, 8, 0.42)';
      ctx.beginPath();
      ctx.ellipse(23, 62, 14, 54, 0, 0, Math.PI * 2);
      ctx.fill();

      const posts = 7;
      for (let i = 0; i < posts; i++) {
        const py = 11 + i * 14;
        if (lv === 3) {
          drawOutlinedRoundRect(ctx, 10, py, 24, 15, 3, '#57534e', 2);
          drawOutlinedRoundRect(ctx, 12, py - 2, 20, 6, 2, '#b45309', 1.6);
          // Outward steel spikes left & right
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(10, py + 4);
          ctx.lineTo(2, py + 7.5);
          ctx.lineTo(10, py + 11);
          ctx.moveTo(34, py + 4);
          ctx.lineTo(42, py + 7.5);
          ctx.lineTo(34, py + 11);
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          drawOutlinedRoundRect(ctx, 13, py, 18, 14, 4, lv === 2 ? '#805734' : '#9c6635', 2);
          // Pointed tip shading on top of each vertical stake
          ctx.fillStyle = '#d4a36a';
          ctx.beginPath();
          ctx.ellipse(22, py + 4, 6.5, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (lv === 2) {
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(13, py + 8, 18, 3);
          }
        }
      }
    });
  }

  // Wall ruins (H & V)
  drawCanvas2x(scene, 'wall_h_ruin', 110, 40, (ctx) => {
    for (const [x, y, w, h, rot] of [
      [16, 18, 30, 8, -0.22],
      [48, 22, 26, 8, 0.18],
      [76, 17, 24, 8, -0.14],
    ]) {
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rot);
      drawOutlinedRoundRect(ctx, -w / 2, -h / 2, w, h, 2, '#5c3b20', 1.8);
      ctx.restore();
    }
  });
  drawCanvas2x(scene, 'wall_v_ruin', 40, 110, (ctx) => {
    for (const [x, y, w, h, rot] of [
      [15, 16, 8, 28, 0.25],
      [17, 48, 8, 24, -0.2],
      [15, 76, 8, 24, 0.16],
    ]) {
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rot);
      drawOutlinedRoundRect(ctx, -w / 2, -h / 2, w, h, 2, '#5c3b20', 1.8);
      ctx.restore();
    }
  });

  // =========================================================================
  // SPIKE TRAPS (Sunken Timber-and-Iron Pit with Angled 3D Spikes!)
  // =========================================================================
  for (let lv = 1; lv <= 3; lv++) {
    drawCanvas2x(scene, `trap_lv${lv}`, 86, 86, (ctx) => {
      const r = 30 + lv * 3;
      // Outer recessed wood/stone collar
      drawOutlinedCircle(ctx, 43, 44, r + 3, lv === 3 ? '#7c2d12' : lv === 2 ? '#475569' : '#5c3b20', 2.2);
      // Dark pit interior
      const pitG = ctx.createRadialGradient(43, 44, 4, 43, 44, r - 2);
      pitG.addColorStop(0, lv === 3 ? '#b91c1c' : '#181412');
      pitG.addColorStop(1, lv === 3 ? '#450a0a' : '#261f1a');
      ctx.fillStyle = pitG;
      ctx.beginPath();
      ctx.arc(43, 44, r - 2, 0, Math.PI * 2);
      ctx.fill();

      // Cross iron grate bars
      ctx.strokeStyle = lv === 3 ? '#f97316' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(43 - r + 5, 44);
      ctx.lineTo(43 + r - 5, 44);
      ctx.moveTo(43, 44 - r + 5);
      ctx.lineTo(43, 44 + r - 5);
      ctx.stroke();

      // 3D shaded spikes sticking up
      const spikePts = [
        [43, 44],
        [29, 34],
        [57, 34],
        [29, 54],
        [57, 54],
        [43, 27],
        [43, 61],
        [24, 44],
        [62, 44],
      ];
      for (const [sx, sy] of spikePts) {
        ctx.fillStyle = lv === 3 ? '#fde047' : lv === 2 ? '#e2e8f0' : '#d6b07c';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 8);
        ctx.lineTo(sx + 4.5, sy + 4);
        ctx.lineTo(sx - 4.5, sy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }

  // =========================================================================
  // FIXED PAD STONE FOUNDATION SOCKETS (Replaces ugly wireframe boxes!)
  // =========================================================================
  const padEmblems: Array<[string, (ctx: CanvasRenderingContext2D) => void]> = [
    [
      'pad_socket_wall',
      (ctx) => {
        // Subtle 3 wooden stake silhouettes
        for (const px of [34, 44, 54]) {
          ctx.fillStyle = 'rgba(244, 214, 152, 0.34)';
          ctx.beginPath();
          ctx.moveTo(px - 3.5, 56);
          ctx.lineTo(px - 3.5, 36);
          ctx.lineTo(px, 30);
          ctx.lineTo(px + 3.5, 36);
          ctx.lineTo(px + 3.5, 56);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillRect(28, 43, 32, 3.5);
      },
    ],
    [
      'pad_socket_tower',
      (ctx) => {
        // Stylized turret tower silhouette
        ctx.fillStyle = 'rgba(244, 214, 152, 0.34)';
        ctx.fillRect(34, 38, 20, 18);
        ctx.fillRect(31, 31, 26, 8);
        ctx.fillRect(31, 27, 6, 5);
        ctx.fillRect(41, 27, 6, 5);
        ctx.fillRect(51, 27, 6, 5);
      },
    ],
    [
      'pad_socket_trap',
      (ctx) => {
        // 3 sharp spike silhouettes
        ctx.fillStyle = 'rgba(244, 214, 152, 0.34)';
        for (const [sx, sy] of [
          [34, 51],
          [44, 47],
          [54, 51],
        ]) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - 14);
          ctx.lineTo(sx + 5, sy + 2);
          ctx.lineTo(sx - 5, sy + 2);
          ctx.closePath();
          ctx.fill();
        }
      },
    ],
  ];

  for (const [key, drawEmblem] of padEmblems) {
    drawCanvas2x(scene, key, 88, 88, (ctx) => {
      // Recessed stone ring baseplate
      ctx.fillStyle = 'rgba(22, 18, 14, 0.45)';
      ctx.beginPath();
      ctx.arc(44, 44, 37, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(205, 178, 134, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 4 carved stone corner lugs
      ctx.fillStyle = 'rgba(130, 118, 102, 0.52)';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(44 + Math.cos(a) * 34, 44 + Math.sin(a) * 34, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      drawEmblem(ctx);
    });
  }
}

function buildZombieTextures(scene: Phaser.Scene): void {
  // Upright 3/4 Zombies (face RIGHT by default; flipX in ZombieEntity!)

  // 1. Walker
  drawCanvas2x(scene, 'zombie_walker', 54, 62, (ctx) => {
    ctx.fillStyle = 'rgba(8, 10, 8, 0.4)';
    ctx.beginPath();
    ctx.ellipse(27, 54, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dragging legs
    drawOutlinedRoundRect(ctx, 18, 45, 7, 10, 2, '#2d3730', 1.8);
    drawOutlinedRoundRect(ctx, 29, 44, 7, 10, 2, '#3a463d', 1.8);

    // Tattered jacket torso
    drawOutlinedRoundRect(ctx, 16, 26, 20, 21, 6, '#475248', 2);
    // Outstretched rotting arms reaching right
    drawOutlinedRoundRect(ctx, 31, 29, 17, 6, 3, '#6d9159', 1.8);
    drawOutlinedRoundRect(ctx, 28, 35, 16, 5.5, 3, '#587846', 1.8);

    // Hunched head
    drawOutlinedCircle(ctx, 29, 19, 10.5, '#73995d', 2);
    // Tattered dark hair patch
    ctx.fillStyle = '#2b3328';
    ctx.beginPath();
    ctx.arc(27, 15, 9, Math.PI, Math.PI * 1.9);
    ctx.fill();
    // Glowing red eye
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath();
    ctx.arc(34, 18.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // 2. Runner (crouched feral sprinter)
  drawCanvas2x(scene, 'zombie_runner', 52, 54, (ctx) => {
    ctx.fillStyle = 'rgba(8, 10, 8, 0.36)';
    ctx.beginPath();
    ctx.ellipse(26, 46, 13, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    drawOutlinedRoundRect(ctx, 14, 37, 7, 10, 2, '#42362d', 1.8);
    drawOutlinedRoundRect(ctx, 28, 37, 7, 10, 2, '#4f4035', 1.8);

    // Leaning forward feral torso
    ctx.save();
    ctx.translate(25, 30);
    ctx.rotate(0.28);
    drawOutlinedRoundRect(ctx, -10, -10, 20, 19, 6, '#5c4a3c', 2);
    ctx.restore();

    // Clawed reaching arm
    drawOutlinedRoundRect(ctx, 30, 24, 17, 5, 2.5, '#9ab868', 1.8);
    // Lean skull head
    drawOutlinedCircle(ctx, 33, 17, 9, '#9bb868', 2);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(38, 16.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3. Brute (massive hulking wall-breaker with wooden club)
  drawCanvas2x(scene, 'zombie_brute', 80, 86, (ctx) => {
    ctx.fillStyle = 'rgba(8, 10, 8, 0.48)';
    ctx.beginPath();
    ctx.ellipse(40, 75, 25, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick legs
    drawOutlinedRoundRect(ctx, 24, 59, 12, 16, 4, '#2e2724', 2.2);
    drawOutlinedRoundRect(ctx, 43, 59, 12, 16, 4, '#3b322e', 2.2);

    // Huge muscular torso in torn overalls
    drawOutlinedRoundRect(ctx, 18, 25, 42, 38, 12, '#4d6140', 2.4);
    drawOutlinedRoundRect(ctx, 22, 42, 34, 21, 6, '#3a3029', 2);

    // Massive right arm gripping splintered log club
    drawOutlinedRoundRect(ctx, 51, 32, 16, 22, 7, '#607a4f', 2.2);
    drawOutlinedRoundRect(ctx, 57, 14, 11, 32, 4, '#6b4222', 2.1);

    // Small angry hunched head
    drawOutlinedCircle(ctx, 42, 21, 13, '#678554', 2.3);
    ctx.fillStyle = '#ff5722';
    ctx.beginPath();
    ctx.arc(48, 20, 2.8, 0, Math.PI * 2);
    ctx.fill();
  });

  // 4. Spitter (luminescent toxic acid carrier)
  drawCanvas2x(scene, 'zombie_spitter', 56, 62, (ctx) => {
    ctx.fillStyle = 'rgba(8, 10, 8, 0.4)';
    ctx.beginPath();
    ctx.ellipse(28, 54, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    drawOutlinedRoundRect(ctx, 19, 44, 7, 10, 2, '#1f362a', 1.8);
    drawOutlinedRoundRect(ctx, 30, 44, 7, 10, 2, '#274535', 1.8);

    // Glowing acid sac hunched on back
    drawOutlinedCircle(ctx, 18, 27, 10.5, '#4ade80', 2);
    ctx.fillStyle = '#dcfce7';
    ctx.beginPath();
    ctx.arc(16, 24, 4, 0, Math.PI * 2);
    ctx.fill();

    drawOutlinedRoundRect(ctx, 20, 27, 19, 20, 7, '#2f523e', 2);
    drawOutlinedCircle(ctx, 33, 20, 10, '#5a946b', 2);
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.arc(38.5, 19.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // 5. Boss: Blight Overlord (Enormous Crowned Woodland Tyrant)
  drawCanvas2x(scene, 'zombie_boss', 124, 132, (ctx) => {
    const aura = ctx.createRadialGradient(62, 74, 16, 62, 74, 60);
    aura.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
    aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, 124, 132);

    ctx.fillStyle = 'rgba(8, 8, 10, 0.56)';
    ctx.beginPath();
    ctx.ellipse(62, 118, 40, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tattered crimson war-mantle behind body
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(30, 46);
    ctx.lineTo(14, 108);
    ctx.lineTo(44, 104);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Armored Boots
    drawOutlinedRoundRect(ctx, 38, 94, 18, 23, 5, '#2b2428', 2.5);
    drawOutlinedRoundRect(ctx, 66, 94, 18, 23, 5, '#3b3136', 2.5);

    // Massive Armored Chest & Glowing Cracked Rib Core
    drawOutlinedRoundRect(ctx, 30, 44, 62, 54, 16, '#3d2433', 2.8);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(64, 68, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(64, 68, 5, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Spiked Pauldrons
    drawOutlinedCircle(ctx, 34, 52, 15, '#523443', 2.6);
    drawOutlinedCircle(ctx, 88, 52, 15, '#523443', 2.6);

    // Giant Rusted Cleaver Blade on right hand
    drawOutlinedRoundRect(ctx, 90, 26, 15, 58, 4, '#94a3b8', 2.4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(92, 28, 4, 34);

    // Horned Crowned Tyrant Head
    drawOutlinedCircle(ctx, 64, 34, 19, '#5e784b', 2.6);
    // Bone horns curving upward
    ctx.fillStyle = '#ede0c8';
    ctx.beginPath();
    ctx.moveTo(50, 24);
    ctx.quadraticCurveTo(34, 10, 38, 2);
    ctx.quadraticCurveTo(47, 14, 57, 19);
    ctx.moveTo(78, 24);
    ctx.quadraticCurveTo(94, 10, 90, 2);
    ctx.quadraticCurveTo(81, 14, 71, 19);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Glowing Crimson Eyes
    ctx.fillStyle = '#ff1744';
    ctx.beginPath();
    ctx.arc(69, 34, 3.6, 0, Math.PI * 2);
    ctx.arc(78, 34, 3.6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function buildPickupAndProjectileTextures(scene: Phaser.Scene): void {
  drawCanvas2x(scene, 'wood_log', 24, 16, (ctx) => {
    drawOutlinedRoundRect(ctx, 2, 3, 19, 10, 4, '#8a5224', 1.8);
    ctx.fillStyle = '#eec48c';
    ctx.beginPath();
    ctx.ellipse(19, 8, 3, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });

  drawCanvas2x(scene, 'heal_orb', 26, 26, (ctx) => {
    const g = ctx.createRadialGradient(13, 13, 2, 13, 13, 11);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#4ade80');
    g.addColorStop(1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 26, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(11.5, 8, 3, 10);
    ctx.fillRect(8, 11.5, 10, 3);
  });

  drawCanvas2x(scene, 'arrow_proj', 28, 12, (ctx) => {
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(3, 6);
    ctx.lineTo(23, 6);
    ctx.stroke();
    // Fletching feathers
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(6, 6);
    ctx.lineTo(2, 2.5);
    ctx.moveTo(6, 6);
    ctx.lineTo(2, 9.5);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(27, 6);
    ctx.lineTo(20, 2);
    ctx.lineTo(20, 10);
    ctx.closePath();
    ctx.fill();
  });

  drawCanvas2x(scene, 'acid_proj', 20, 20, (ctx) => {
    const g = ctx.createRadialGradient(10, 10, 2, 10, 10, 9);
    g.addColorStop(0, '#ecfccb');
    g.addColorStop(0.55, '#84cc16');
    g.addColorStop(1, 'rgba(77, 124, 15, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 20, 20);
  });
}
