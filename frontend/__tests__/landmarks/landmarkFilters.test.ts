import {
  applyLandmarkFiltersAndSort,
  countActiveFilters,
  extractUniqueTags,
  INITIAL_FILTER_STATE,
  LandmarkFilterState,
} from '../../src/modules/landmarks/utils/landmarkFilters';
import { Landmark } from '../../src/modules/landmarks/types/landmark.types';

const LANDMARKS: Landmark[] = [
  {
    id: 1,
    name: 'Львівська Ратуша',
    description: 'Адміністративна будівля в центрі Львова.',
    architectureStyle: 'Неокласицизм',
    buildYear: 1835,
    category: 'Архітектура',
    latitude: 49.8418,
    longitude: 24.0316,
  },
  {
    id: 2,
    name: 'Оперний Театр',
    description: 'Театр опери та балету.',
    architectureStyle: 'Неоренесанс',
    buildYear: 1900,
    category: 'Культура',
    latitude: 49.844,
    longitude: 24.0263,
  },
  {
    id: 3,
    name: 'Латинський Катедральний Собор',
    description: 'Головний католицький храм Львова.',
    architectureStyle: 'Готика / Бароко',
    buildYear: 1481,
    category: 'Релігія',
    latitude: 49.8407,
    longitude: 24.0308,
  },
  {
    id: 4,
    name: 'Бернардинський Монастир',
    description: 'Оборонний монастирський комплекс.',
    architectureStyle: 'Ренесанс / Бароко',
    buildYear: 1630,
    category: 'Релігія / Оборонна архітектура',
    latitude: 49.8397,
    longitude: 24.0345,
  },
  {
    id: 5,
    name: 'Домініканський Собор',
    description: 'Бароковий костел.',
    architectureStyle: 'Бароко',
    buildYear: 1759,
    category: 'Релігія',
    latitude: 49.8415,
    longitude: 24.0344,
  },
  {
    id: 6,
    name: 'Без року',
    description: 'Пам’ятка без дати.',
    architectureStyle: null,
    buildYear: null,
    category: null,
    latitude: 49.9,
    longitude: 24.1,
  },
];

const filters = (overrides: Partial<LandmarkFilterState> = {}): LandmarkFilterState => ({
  ...INITIAL_FILTER_STATE,
  ...overrides,
});

const ids = (items: Landmark[]) => items.map((l) => l.id);

describe('extractUniqueTags', () => {
  it('splits on "/" and de-duplicates', () => {
    expect(extractUniqueTags(LANDMARKS, (l) => l.architectureStyle)).toEqual([
      'Неокласицизм',
      'Неоренесанс',
      'Готика',
      'Бароко',
      'Ренесанс',
    ]);
  });

  it('skips empty values', () => {
    expect(extractUniqueTags([LANDMARKS[5]], (l) => l.category)).toEqual([]);
  });
});

describe('countActiveFilters', () => {
  it('is 0 for the initial state', () => {
    expect(countActiveFilters(INITIAL_FILTER_STATE)).toBe(0);
  });

  it('counts every selected chip plus a non-default sort', () => {
    expect(
      countActiveFilters(filters({ categories: ['a', 'b'], styles: ['c'], eras: ['17th'], sortBy: 'oldest' })),
    ).toBe(5);
  });
});

describe('applyLandmarkFiltersAndSort', () => {
  it('returns everything in original order with no filters', () => {
    expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters()))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('does not mutate the input array when sorting', () => {
    const copy = [...LANDMARKS];
    applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'alphabetical' }));
    expect(LANDMARKS).toEqual(copy);
  });

  describe('search', () => {
    it('matches name case-insensitively and trims the query', () => {
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '  ОПЕРНИЙ ', filters()))).toEqual([2]);
    });

    it('matches description, category and style', () => {
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, 'католицький', filters()))).toEqual([3]);
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, 'культура', filters()))).toEqual([2]);
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, 'готика', filters()))).toEqual([3]);
    });

    it('returns [] when nothing matches', () => {
      expect(applyLandmarkFiltersAndSort(LANDMARKS, 'ейфелева', filters())).toEqual([]);
    });
  });

  it('category filter matches substrings and is OR-ed', () => {
    expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ categories: ['релігія'] })))).toEqual([3, 4, 5]);
    expect(
      ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ categories: ['Культура', 'Оборонна архітектура'] }))),
    ).toEqual([2, 4]);
  });

  it('style filter is OR-ed and AND-ed with categories', () => {
    expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ styles: ['Бароко'] })))).toEqual([3, 4, 5]);
    expect(
      ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ styles: ['Бароко'], categories: ['Оборонна'] }))),
    ).toEqual([4]);
  });

  it.each([
    ['before1600', [3]],
    ['17th', [4]],
    ['18th', [5]],
    ['19th20th', [1, 2]],
  ] as const)('era %s', (era, expected) => {
    expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ eras: [era] })))).toEqual(expected);
  });

  it('era boundaries: 1600 is 17th century, 1800 is 19th', () => {
    const edge: Landmark[] = [
      { ...LANDMARKS[0], id: 10, buildYear: 1600 },
      { ...LANDMARKS[0], id: 11, buildYear: 1800 },
      { ...LANDMARKS[0], id: 12, buildYear: 1599 },
    ];
    expect(ids(applyLandmarkFiltersAndSort(edge, '', filters({ eras: ['17th'] })))).toEqual([10]);
    expect(ids(applyLandmarkFiltersAndSort(edge, '', filters({ eras: ['19th20th'] })))).toEqual([11]);
    expect(ids(applyLandmarkFiltersAndSort(edge, '', filters({ eras: ['before1600'] })))).toEqual([12]);
  });

  it('multiple eras are OR-ed; landmarks without a year never match an era', () => {
    expect(
      ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ eras: ['before1600', '18th'] }))),
    ).toEqual([3, 5]);
    expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ eras: ['all'] })))).toEqual([]);
  });

  describe('sorting', () => {
    it('oldest puts landmarks without a year last', () => {
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'oldest' })))).toEqual([
        3, 4, 5, 1, 2, 6,
      ]);
    });

    it('newest puts landmarks without a year last', () => {
      expect(ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'newest' })))).toEqual([
        2, 1, 5, 4, 3, 6,
      ]);
    });

    it('alphabetical uses Ukrainian collation', () => {
      const names = applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'alphabetical' })).map(
        (l) => l.name,
      );
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'uk')));
      expect(names[0]).toBe('Без року');
    });

    it('nearest sorts by distance from the reference point (Ратуша by default)', () => {
      const sorted = ids(applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'nearest' })));
      expect(sorted[0]).toBe(1);
      expect(sorted[sorted.length - 1]).toBe(6);
    });

    it('nearest honours a custom reference point', () => {
      const sorted = ids(
        applyLandmarkFiltersAndSort(LANDMARKS, '', filters({ sortBy: 'nearest' }), { lat: 49.844, lng: 24.0263 }),
      );
      expect(sorted[0]).toBe(2);
    });
  });
});
