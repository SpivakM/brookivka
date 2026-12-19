import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LanguageProvider, useLanguage } from '../../src/shared/context/LanguageContext';
import { translations } from '../../src/shared/locales/translations';

const STORAGE_KEY = 'app_language';
const storage = AsyncStorage as unknown as { setItem: jest.Mock; getItem: jest.Mock; __reset: () => void };

const wrapper = ({ children }: { children: React.ReactNode }) => <LanguageProvider>{children}</LanguageProvider>;

/** Every nested key path of an object, e.g. "settings.tips.arTitle". */
function keyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? keyPaths(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

beforeEach(() => {
  storage.__reset();
  jest.clearAllMocks();
});

describe('LanguageContext', () => {
  it('defaults to Ukrainian', async () => {
    const { result } = await renderHook(() => useLanguage(), { wrapper });
    expect(result.current.language).toBe('uk');
    expect(result.current.t).toBe(translations.uk);
  });

  it('works without a provider (falls back to Ukrainian)', async () => {
    const { result } = await renderHook(() => useLanguage());
    expect(result.current.language).toBe('uk');
    expect(result.current.t.search.placeholder).toBe(translations.uk.search.placeholder);
  });

  it('restores a saved language on start', async () => {
    await storage.setItem(STORAGE_KEY, 'en');
    const { result } = await renderHook(() => useLanguage(), { wrapper });
    await waitFor(() => expect(result.current.language).toBe('en'));
    expect(result.current.t).toBe(translations.en);
  });

  it('ignores an unknown saved value', async () => {
    await storage.setItem(STORAGE_KEY, 'de');
    const { result } = await renderHook(() => useLanguage(), { wrapper });
    await act(async () => {});
    expect(result.current.language).toBe('uk');
  });

  it('setLanguage switches texts and persists the choice', async () => {
    const { result } = await renderHook(() => useLanguage(), { wrapper });
    await act(async () => result.current.setLanguage('en'));

    expect(result.current.language).toBe('en');
    expect(result.current.t.search.placeholder).toBe('Search...');
    expect(storage.setItem).toHaveBeenLastCalledWith(STORAGE_KEY, 'en');
  });
});

describe('translations', () => {
  it('English and Ukrainian define exactly the same keys', () => {
    expect(keyPaths(translations.en).sort()).toEqual(keyPaths(translations.uk).sort());
  });

  it('no translation is empty (prefix/suffix keys may be, e.g. English has no year suffix)', () => {
    for (const lang of ['uk', 'en'] as const) {
      const empty = keyPaths(translations[lang]).filter((path) => {
        if (/(Prefix|Suffix)$/.test(path)) return false;
        const value = path.split('.').reduce<any>((node, key) => node[key], translations[lang]);
        return typeof value === 'string' && value.trim() === '';
      });
      expect({ lang, empty }).toEqual({ lang, empty: [] });
    }
  });
});
