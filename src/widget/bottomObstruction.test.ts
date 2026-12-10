import { describe, expect, it } from 'vitest';
import { obstructionOffset, OBSTRUCTION_GAP_PX } from './bottomObstruction';

const H = 864;
const bar = (height: number, bottom = H) => ({ top: bottom - height, bottom, height });

describe('clearing a host page bottom overlay', () => {
  it('is zero when nothing is pinned to the bottom edge', () => {
    expect(obstructionOffset([], H)).toBe(0);
  });

  it('lifts above a cookie notice by its height plus the gap', () => {
    // Apollo's notice on jeepofchicago.com desktop is ~128px tall.
    expect(obstructionOffset([bar(128)], H)).toBe(128 + OBSTRUCTION_GAP_PX);
  });

  it('clears the tallest of several bars', () => {
    expect(obstructionOffset([bar(56), bar(140)], H)).toBe(140 + OBSTRUCTION_GAP_PX);
  });

  it('ignores a layer that does not reach the bottom edge (a sticky header)', () => {
    expect(obstructionOffset([{ top: 0, bottom: 80, height: 80 }], H)).toBe(0);
  });

  it('never chases a modal or full-screen overlay', () => {
    expect(obstructionOffset([bar(H)], H)).toBe(0);
    expect(obstructionOffset([bar(Math.round(H * 0.6))], H)).toBe(0);
  });

  it('tolerates sub-pixel rounding at the bottom edge', () => {
    expect(obstructionOffset([bar(100, H - 1.5)], H)).toBeGreaterThan(0);
  });

  it('ignores zero-height layers and a bad viewport', () => {
    expect(obstructionOffset([bar(0)], H)).toBe(0);
    expect(obstructionOffset([bar(100)], 0)).toBe(0);
  });
});
