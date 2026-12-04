import type { Polarity } from './types';

// 5-class ColorBrewer ramps (OrRd, GnBu, PuOr), all rated colorblind-safe. Apache-2.0, colorbrewer2.org.
export const sequentialAdverse = ['#fef0d9', '#fdcc8a', '#fc8d59', '#e34a33', '#b30000'] as const;
export const sequentialProtective = ['#f0f9e8', '#bae4bc', '#7bccc4', '#43a2ca', '#0868ac'] as const;
export const divergingBenchmark = ['#5e3c99', '#b2abd2', '#f7f7f7', '#fdb863', '#e66101'] as const;
export const missingDataFill = '#d9d9d9';
export const missingHatch = '#8c8c8c';

export function rampFor(polarity: Polarity): readonly string[] {
  return polarity === 'adverse' ? sequentialAdverse : sequentialProtective;
}

/** Count of breaks strictly below value: the 0-based class a value falls in. */
export function classIndex(value: number, breaks: number[]): number {
  return breaks.filter((b) => b < value).length;
}

/** Diagonal hatch over missingDataFill, so missing reads as missing, not as a low class. */
export function missingPattern(ctx: CanvasRenderingContext2D): CanvasPattern {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 8;
  const t = tile.getContext('2d')!;
  t.fillStyle = missingDataFill;
  t.fillRect(0, 0, 8, 8);
  t.strokeStyle = missingHatch;
  t.lineWidth = 1;
  t.beginPath();
  t.moveTo(0, 8);
  t.lineTo(8, 0);
  t.moveTo(-2, 2);
  t.lineTo(2, -2);
  t.moveTo(6, 10);
  t.lineTo(10, 6);
  t.stroke();
  return ctx.createPattern(tile, 'repeat')!;
}
