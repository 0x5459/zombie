import Phaser from 'phaser';
import type { Rng } from '../rules/rng.ts';

/**
 * Pixel-exact offscreen buffer that simultaneously paints unlit albedo pixels
 * and a heightfield (0..255), then derives a crisp tangent-space Normal Map
 * canvas for Phaser 4 `setLighting(true)` real-time 2D point lights.
 */
export class PixelSurface {
  readonly width: number;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly heights: Uint8Array;
  readonly alphaMask: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D canvas context');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.heights = new Uint8Array(width * height);
    this.alphaMask = new Uint8Array(width * height);
  }

  px(x: number, y: number, color: string, h = 128): this {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return this;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(ix, iy, 1, 1);
    const idx = iy * this.width + ix;
    this.heights[idx] = Math.max(0, Math.min(255, Math.round(h)));
    this.alphaMask[idx] = 1;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, color: string, elev = 128): this {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    if (x1 <= x0 || y1 <= y0) return this;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const clampedH = Math.max(0, Math.min(255, Math.round(elev)));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = py * this.width + px;
        this.heights[idx] = clampedH;
        this.alphaMask[idx] = 1;
      }
    }
    return this;
  }

  /** Soft pixel-dithered ground shadow oval (semi-transparent dark tint, does not overwrite outline). */
  shadowOval(cx: number, cy: number, rx: number, ry: number, alpha = 0.42): this {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry));
    this.ctx.fillStyle = `rgba(6, 10, 14, ${alpha})`;
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) / Math.max(0.5, rx);
        const ny = (py + 0.5 - cy) / Math.max(0.5, ry);
        const d2 = nx * nx + ny * ny;
        if (d2 <= 0.72 || (d2 <= 1.0 && ((px + py) & 1) === 0)) {
          this.ctx.fillRect(px, py, 1, 1);
        }
      }
    }
    return this;
  }

  /** Rounded pixel ellipse with dome-shaped heightmap for smooth 2D normal lighting. */
  dome(cx: number, cy: number, rx: number, ry: number, color: string, baseElev = 105, peakElev = 235): this {
    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry + 1));
    this.ctx.fillStyle = color;
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) / Math.max(0.5, rx);
        const ny = (py + 0.5 - cy) / Math.max(0.5, ry);
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1.0) {
          this.ctx.fillRect(px, py, 1, 1);
          const idx = py * this.width + px;
          const domeZ = Math.sqrt(Math.max(0, 1 - d2));
          this.heights[idx] = Math.min(255, Math.round(baseElev + (peakElev - baseElev) * domeZ));
          this.alphaMask[idx] = 1;
        }
      }
    }
    return this;
  }

  /**
   * Painterly pixel foliage cluster: draws an organic jagged leaf bunch with
   * 3-tone directional shading (deep underside -> body -> sunlit top-left leaf crown).
   */
  leafCluster(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    shadowCol: string,
    midCol: string,
    hiCol: string,
    rng: Rng,
    topHighlight?: string,
  ): this {
    // Organic ragged shadow silhouette made of overlapping mini-tufts
    const subCount = Math.max(4, Math.round((rx + ry) * 0.75));
    const subBlobs: Array<{ x: number; y: number; r: number }> = [];
    for (let i = 0; i < subCount; i++) {
      const a = (i / subCount) * Math.PI * 2 + rng.range(-0.35, 0.35);
      const dist = rng.range(0.2, 0.72);
      subBlobs.push({
        x: cx + Math.cos(a) * rx * dist,
        y: cy + Math.sin(a) * ry * dist,
        r: rng.range(2.4, Math.max(3.2, Math.min(rx, ry) * 0.58)),
      });
    }
    // Base dark foliage mass
    this.dome(cx, cy + 1, rx, ry, shadowCol, 115, 195);
    for (const b of subBlobs) {
      this.dome(b.x, b.y + 1, b.r, b.r * 0.85, shadowCol, 120, 200);
    }
    // Mid foliage shifted slightly up-left
    this.dome(cx - 0.8, cy - 0.8, rx * 0.88, ry * 0.82, midCol, 150, 225);
    for (const b of subBlobs) {
      if (b.y <= cy + ry * 0.35) {
        this.dome(b.x - 0.6, b.y - 0.8, b.r * 0.82, b.r * 0.72, midCol, 165, 235);
      }
    }
    // Sunlit leaf highlights in upper-left hemisphere (2-3px painterly leaf clusters)
    for (const b of subBlobs) {
      if (b.y < cy + ry * 0.05 && b.x <= cx + rx * 0.45) {
        this.dome(b.x - 1, b.y - 1.4, Math.max(1.6, b.r * 0.55), Math.max(1.4, b.r * 0.48), hiCol, 205, 250);
      }
    }
    if (topHighlight) {
      this.rect(Math.round(cx - rx * 0.45), Math.round(cy - ry * 0.65), Math.max(2, Math.round(rx * 0.55)), 2, topHighlight, 255);
      this.px(Math.round(cx - rx * 0.1), Math.round(cy - ry * 0.78), topHighlight, 255);
    }
    return this;
  }

  /** Integer Bresenham pixel line. */
  line(x0: number, y0: number, x1: number, y1: number, color: string, elev = 180): this {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      this.px(ix0, iy0, color, elev);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
    return this;
  }

  /** Crisp 1px dark silhouette outline around solid foreground pixels (ignores shadowOval pixels). */
  outline(color: string): this {
    const copy = new Uint8Array(this.alphaMask);
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const;
    this.ctx.fillStyle = color;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        if (copy[idx] === 1) continue;
        let touches = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < this.width && ny < this.height && copy[ny * this.width + nx] === 1) {
            touches = true;
            break;
          }
        }
        if (touches) {
          this.ctx.fillRect(x, y, 1, 1);
          this.alphaMask[idx] = 1;
          this.heights[idx] = 45;
        }
      }
    }
    return this;
  }

  /** Converts the accumulated heightfield into a tangent-space Normal Map canvas. */
  buildNormalCanvas(strength = 2.0): HTMLCanvasElement {
    const nCanvas = document.createElement('canvas');
    nCanvas.width = this.width;
    nCanvas.height = this.height;
    const nCtx = nCanvas.getContext('2d')!;
    const img = nCtx.createImageData(this.width, this.height);
    const data = img.data;

    const sampleH = (x: number, y: number): number => {
      const cx = Math.max(0, Math.min(this.width - 1, x));
      const cy = Math.max(0, Math.min(this.height - 1, y));
      const idx = cy * this.width + cx;
      return this.alphaMask[idx] ? this.heights[idx]! / 255 : 0;
    };

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        const p = idx * 4;
        if (!this.alphaMask[idx]) {
          data[p] = 128;
          data[p + 1] = 128;
          data[p + 2] = 255;
          data[p + 3] = 0;
          continue;
        }
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const gx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const gy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

        let nx = -gx;
        let ny = gy;
        let nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        data[p] = Math.round(nx * 127 + 128);
        data[p + 1] = Math.round(ny * 127 + 128);
        data[p + 2] = Math.round(nz * 127 + 128);
        data[p + 3] = 255;
      }
    }

    nCtx.putImageData(img, 0, 0);
    return nCanvas;
  }
}

export function registerPixelTexture(
  scene: Phaser.Scene,
  key: string,
  surface: PixelSurface,
  withNormal = true,
  normalStrength = 1.9,
): void {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  const tex = scene.textures.addCanvas(key, surface.canvas);
  if (!tex) return;
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  if (withNormal) {
    const normalCanvas = surface.buildNormalCanvas(normalStrength);
    tex.setDataSource(normalCanvas);
  }
}
