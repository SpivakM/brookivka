import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import {
  DARK_THEME,
  LIGHT_THEME,
  ThemeProvider,
  useTheme,
} from '../../src/shared/context/ThemeContext';
import { RoutesProvider, useRoutes } from '../../src/shared/context/RoutesContext';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'dark'),
}));

// The hook is mocked at its module path, so read the mock back from there.
// eslint-disable-next-line @react-native/no-deep-imports
const mockedScheme = require('react-native/Libraries/Utilities/useColorScheme').default as jest.Mock;

const themeWrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;

describe('ThemeContext', () => {
  beforeEach(() => mockedScheme.mockReturnValue('dark'));

  it('follows the system scheme by default', async () => {
    mockedScheme.mockReturnValue('light');
    const { result } = await renderHook(() => useTheme(), { wrapper: themeWrapper });
    expect(result.current.themePreference).toBe('system');
    expect(result.current.themeMode).toBe('light');
    expect(result.current.colors).toBe(LIGHT_THEME);
  });

  it('treats an unknown system scheme as dark', async () => {
    mockedScheme.mockReturnValue(null);
    const { result } = await renderHook(() => useTheme(), { wrapper: themeWrapper });
    expect(result.current.themeMode).toBe('dark');
    expect(result.current.colors).toBe(DARK_THEME);
  });

  it('an explicit preference overrides the system scheme', async () => {
    const { result } = await renderHook(() => useTheme(), { wrapper: themeWrapper });
    await act(async () => result.current.setThemeMode('light'));
    expect(result.current.themePreference).toBe('light');
    expect(result.current.colors.mode).toBe('light');
  });

  it('toggleTheme flips the effective theme starting from the system one', async () => {
    const { result } = await renderHook(() => useTheme(), { wrapper: themeWrapper });
    await act(async () => result.current.toggleTheme());
    expect(result.current.themeMode).toBe('light');
    await act(async () => result.current.toggleTheme());
    expect(result.current.themeMode).toBe('dark');
    expect(result.current.themePreference).toBe('dark');
  });

  it('both palettes define the same keys', () => {
    expect(Object.keys(LIGHT_THEME).sort()).toEqual(Object.keys(DARK_THEME).sort());
  });

  it('useTheme throws outside of ThemeProvider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(renderHook(() => useTheme())).rejects.toThrow('ThemeProvider');
  });
});

describe('RoutesContext', () => {
  const routesWrapper = ({ children }: { children: React.ReactNode }) => <RoutesProvider>{children}</RoutesProvider>;

  it('starts empty and stores picked routes, waypoints and mode', async () => {
    const { result } = await renderHook(() => useRoutes(), { wrapper: routesWrapper });
    expect(result.current.pickedRoutes).toEqual([]);
    expect(result.current.customWaypoints).toEqual([]);
    expect(result.current.isOptimalMode).toBe(false);

    const wp = { id: 1, name: 'A', latitude: 1, longitude: 2 };
    await act(async () => {
      result.current.setPickedRoutes([{ id: 'r', title: 'R', distance: '1', duration: '2' } as any]);
      result.current.setCustomWaypoints([wp]);
      result.current.setIsOptimalMode(true);
    });

    expect(result.current.pickedRoutes).toHaveLength(1);
    expect(result.current.customWaypoints).toEqual([wp]);
    expect(result.current.isOptimalMode).toBe(true);
  });

  it('useRoutes throws outside of RoutesProvider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(renderHook(() => useRoutes())).rejects.toThrow('RoutesProvider');
  });
});
