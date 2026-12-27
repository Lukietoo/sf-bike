import { describe, expect, it } from 'vitest';
import {
  createTerrainSmoother,
  filterTerrainProbes,
  type TerrainProbe,
} from './terrainFilter';
import type { TerrainHit } from '../types';

function hit(height: number, normalY = 1, source: TerrainHit['source'] = 'tiles'): TerrainHit {
  const ny = normalY;
  const nx = Math.sqrt(Math.max(0, 1 - ny * ny));
  return {
    point: { x: 0, y: height, z: 0 },
    normal: { x: nx, y: ny, z: 0 },
    height,
    source,
  };
}

function probe(x: number, z: number, sample: TerrainHit | null): TerrainProbe {
  return { x, z, hit: sample };
}

describe('terrain multi-point filtering', () => {
  it('rejects a roof or tree spike above the road median', () => {
    const probes: TerrainProbe[] = [
      probe(0, 0, hit(12.4)),
      probe(1.15, 0, hit(12.1)),
      probe(-1.15, 0, hit(12.2)),
      probe(0, 1.15, hit(18.8)),
      probe(0, -1.15, hit(12.0)),
    ];

    const filtered = filterTerrainProbes(probes, 0, 0, 'tiles');
    expect(filtered).not.toBeNull();
    expect(filtered!.height).toBeGreaterThan(11.8);
    expect(filtered!.height).toBeLessThan(13.0);
  });

  it('ignores near-vertical wall hits when flatter ground samples exist', () => {
    const probes: TerrainProbe[] = [
      probe(0, 0, hit(9.5, 0.12)),
      probe(1.15, 0, hit(4.1, 0.98)),
      probe(-1.15, 0, hit(4.0, 0.97)),
      probe(0, 1.15, hit(4.2, 0.99)),
    ];

    const filtered = filterTerrainProbes(probes, 0, 0, 'tiles');
    expect(filtered).not.toBeNull();
    expect(filtered!.height).toBeGreaterThan(3.8);
    expect(filtered!.height).toBeLessThan(4.5);
    expect(filtered!.normal.y).toBeGreaterThan(0.9);
  });

  it('returns null when every probe misses', () => {
    const filtered = filterTerrainProbes(
      [probe(0, 0, null), probe(1, 0, null)],
      0,
      0,
      'tiles',
    );
    expect(filtered).toBeNull();
  });
});

describe('terrain height and normal smoothing', () => {
  it('eases toward a new height instead of snapping on noisy samples', () => {
    const smoother = createTerrainSmoother({ alpha: 0.5, teleportDistance: 20 });
    const first = smoother.smooth(hit(10), 0, 0);
    const second = smoother.smooth(hit(14), 0.4, 0);

    expect(first.height).toBeCloseTo(10, 6);
    expect(second.height).toBeCloseTo(12, 6);
    expect(second.height).toBeGreaterThan(first.height);
    expect(second.height).toBeLessThan(14);
  });

  it('resets smoothing after a teleport-scale jump', () => {
    const smoother = createTerrainSmoother({ alpha: 0.3, teleportDistance: 8 });
    smoother.smooth(hit(10), 0, 0);
    smoother.smooth(hit(11), 0.5, 0);
    const teleported = smoother.smooth(hit(80), 40, 0);
    expect(teleported.height).toBeCloseTo(80, 6);
  });

  it('keeps the smoothed normal unit length', () => {
    const smoother = createTerrainSmoother({ alpha: 0.4 });
    smoother.smooth(hit(5, 1), 0, 0);
    const next = smoother.smooth(hit(5.4, 0.8), 0.3, 0.1);
    const length = Math.hypot(next.normal.x, next.normal.y, next.normal.z);
    expect(length).toBeCloseTo(1, 5);
  });
});
