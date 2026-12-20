import {
  buildPresetRoutes,
  estimateWalkStats,
  extractLandmarkTags,
  getNextRouteNumber,
  isSameWaypoints,
  LandmarkWithMeta,
} from '../../src/modules/map-routes/utils/routeCalculations';
import { RouteItem } from '../../src/modules/map-routes/types/route.types';

const lm = (id: number, lat: number, lng: number, extra: Partial<LandmarkWithMeta> = {}) =>
  ({ id, name: `L${id}`, latitude: lat, longitude: lng, ...extra } as LandmarkWithMeta);

const route = (id: string, title: string): RouteItem => ({ id, title, distance: '1 км', duration: '10 хв' });

describe('estimateWalkStats', () => {
  it('returns a default for fewer than two points', () => {
    expect(estimateWalkStats([])).toEqual({ distance: '0.5 км', duration: '10 хв' });
    expect(estimateWalkStats([lm(1, 49.84, 24.03)])).toEqual({ distance: '0.5 км', duration: '10 хв' });
  });

  it('estimates distance with a 1.25 detour factor and 4.5 km/h pace', () => {
    // 0.02° of latitude ≈ 2.22 km → ×1.25 ≈ 2.78 km → ≈ 37 min
    expect(estimateWalkStats([lm(1, 49.84, 24.03), lm(2, 49.86, 24.03)])).toEqual({
      distance: '2.8 км',
      duration: '37 хв',
    });
  });

  it('sums every leg of the route', () => {
    const a = lm(1, 49.84, 24.03);
    const b = lm(2, 49.85, 24.03);
    const there = estimateWalkStats([a, b]);
    const thereAndBack = estimateWalkStats([a, b, a]);
    expect(parseFloat(thereAndBack.distance)).toBeCloseTo(parseFloat(there.distance) * 2, 0);
  });

  it('never estimates less than 5 minutes', () => {
    expect(estimateWalkStats([lm(1, 49.84, 24.03), lm(2, 49.84001, 24.03)]).duration).toBe('5 хв');
  });

  it('accounts for longitude shrinking with latitude', () => {
    const east = estimateWalkStats([lm(1, 49.84, 24.03), lm(2, 49.84, 24.04)]);
    const north = estimateWalkStats([lm(1, 49.84, 24.03), lm(2, 49.85, 24.03)]);
    expect(parseFloat(east.distance)).toBeLessThan(parseFloat(north.distance));
  });
});

describe('buildPresetRoutes', () => {
  const five = [
    lm(1, 49.841, 24.031, { buildYear: 1835 }),
    lm(2, 49.844, 24.026),
    lm(3, 49.840, 24.030, { architectureStyle: 'Готика' }),
    lm(4, 49.841, 24.034, { buildYear: 1759 }),
    lm(5, 49.837, 24.026),
  ];

  it('returns nothing for fewer than two landmarks', () => {
    expect(buildPresetRoutes([])).toEqual([]);
    expect(buildPresetRoutes([lm(1, 49.84, 24.03)])).toEqual([]);
  });

  it('builds the three presets from the landmark list', () => {
    const presets = buildPresetRoutes(five);
    expect(presets.map((p) => p.id)).toEqual(['preset-classic', 'preset-architecture', 'preset-express']);
    presets.forEach((p) => {
      expect(p.isPreset).toBe(true);
      expect(p.distance).toMatch(/км$/);
      expect(p.duration).toMatch(/хв$/);
    });
  });

  it('classic = first four landmarks', () => {
    const [classic] = buildPresetRoutes(five);
    expect(classic.waypoints!.map((w) => w.id)).toEqual([1, 2, 3, 4]);
  });

  it('architecture = landmarks with a year or style (max 3)', () => {
    const architecture = buildPresetRoutes(five)[1];
    expect(architecture.waypoints!.map((w) => w.id)).toEqual([1, 3, 4]);
  });

  it('architecture falls back to everything after the first when metadata is scarce', () => {
    const plain = [lm(1, 49.84, 24.03), lm(2, 49.85, 24.03), lm(3, 49.86, 24.03)];
    const architecture = buildPresetRoutes(plain)[1];
    expect(architecture.waypoints!.map((w) => w.id)).toEqual([2, 3]);
  });

  it('express = last, first, second when there are at least four', () => {
    const express = buildPresetRoutes(five)[2];
    expect(express.waypoints!.map((w) => w.id)).toEqual([5, 1, 2]);
  });

  it('express = last two when there are fewer than four', () => {
    const three = five.slice(0, 3);
    const express = buildPresetRoutes(three).find((p) => p.id === 'preset-express')!;
    expect(express.waypoints!.map((w) => w.id)).toEqual([2, 3]);
  });

  it('skips the architecture preset when it would have a single stop', () => {
    const two = [lm(1, 49.84, 24.03), lm(2, 49.85, 24.03)];
    expect(buildPresetRoutes(two).map((p) => p.id)).toEqual(['preset-classic', 'preset-express']);
  });
});

describe('extractLandmarkTags', () => {
  it('splits category and style on / , ; and de-duplicates', () => {
    expect(
      extractLandmarkTags(
        lm(1, 0, 0, { category: 'Релігія / Архітектура', architectureStyle: 'Готика, Бароко; Архітектура' }),
      ),
    ).toEqual(['Релігія', 'Архітектура', 'Готика', 'Бароко']);
  });

  it('returns [] when nothing is set', () => {
    expect(extractLandmarkTags(lm(1, 0, 0))).toEqual([]);
  });
});

describe('isSameWaypoints', () => {
  const a = [lm(1, 0, 0), lm(2, 0, 0)];

  it('compares by id and order', () => {
    expect(isSameWaypoints(a, [lm(1, 9, 9), lm(2, 9, 9)])).toBe(true);
    expect(isSameWaypoints(a, [lm(2, 0, 0), lm(1, 0, 0)])).toBe(false);
  });

  it('is false for different lengths or missing lists', () => {
    expect(isSameWaypoints(a, [lm(1, 0, 0)])).toBe(false);
    expect(isSameWaypoints(undefined, a)).toBe(false);
    expect(isSameWaypoints(a, undefined)).toBe(false);
  });
});

describe('getNextRouteNumber', () => {
  it('starts at 1', () => {
    expect(getNextRouteNumber([])).toBe(1);
  });

  it('continues after the highest "Маршрут №N", ignoring other titles', () => {
    expect(
      getNextRouteNumber([
        route('a', 'Маршрут №2'),
        route('b', '  Маршрут №10 '),
        route('c', 'Класична прогулянка Львовом'),
        route('d', 'Маршрут №3 (копія)'),
      ]),
    ).toBe(11);
  });
});
