import { Alert } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useSavedRoutes } from '../../src/modules/map-routes/hooks/useSavedRoutes';
import { useWalkingRoute } from '../../src/modules/map-routes/hooks/useWalkingRoute';
import * as routesApi from '../../src/modules/map-routes/api/routesApi';
import { RouteItem } from '../../src/modules/map-routes/types/route.types';

jest.mock('../../src/modules/map-routes/api/routesApi');
const api = routesApi as jest.Mocked<typeof routesApi>;

const route = (id: string, title = id): RouteItem => ({ id, title, distance: '1 км', duration: '10 хв' });
const A = { id: 1, name: 'A', latitude: 49.84, longitude: 24.03 };
const B = { id: 2, name: 'B', latitude: 49.845, longitude: 24.035 };
const C = { id: 3, name: 'C', latitude: 49.85, longitude: 24.04 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useSavedRoutes', () => {
  it('clears routes and notifies when there is no token', async () => {
    const onSessionClear = jest.fn();
    const { result } = await renderHook(() => useSavedRoutes(null, onSessionClear));
    expect(result.current.savedRoutes).toEqual([]);
    expect(onSessionClear).toHaveBeenCalled();
    expect(api.fetchSavedRoutesApi).not.toHaveBeenCalled();
  });

  it('loads saved routes for the token', async () => {
    api.fetchSavedRoutesApi.mockResolvedValue([route('a'), route('b')]);
    const { result } = await renderHook(() => useSavedRoutes('tok'));
    await waitFor(() => expect(result.current.savedRoutes).toHaveLength(2));
    expect(api.fetchSavedRoutesApi).toHaveBeenCalledWith('tok');
    expect(result.current.isLoadingSaved).toBe(false);
    expect(result.current.isRouteBookmarked(route('a'))).toBe(true);
    expect(result.current.isRouteBookmarked(route('zzz'))).toBe(false);
  });

  it('keeps an empty list when loading fails', async () => {
    api.fetchSavedRoutesApi.mockRejectedValue(new Error('offline'));
    const { result } = await renderHook(() => useSavedRoutes('tok'));
    await waitFor(() => expect(result.current.isLoadingSaved).toBe(false));
    expect(result.current.savedRoutes).toEqual([]);
  });

  it('reloads when the token changes', async () => {
    api.fetchSavedRoutesApi.mockResolvedValueOnce([route('a')]).mockResolvedValueOnce([route('b')]);
    const { result, rerender } = await renderHook(({ token }: { token: string | null }) => useSavedRoutes(token), {
      initialProps: { token: 'one' as string | null },
    });
    await waitFor(() => expect(result.current.savedRoutes[0]?.id).toBe('a'));
    await rerender({ token: 'two' });
    await waitFor(() => expect(result.current.savedRoutes[0]?.id).toBe('b'));
  });

  it('persistRouteToAccount puts the saved route first and replaces an older copy', async () => {
    api.fetchSavedRoutesApi.mockResolvedValue([route('a', 'old'), route('b')]);
    api.saveRouteToAccountApi.mockResolvedValue(route('a', 'new'));
    const { result } = await renderHook(() => useSavedRoutes('tok'));
    await waitFor(() => expect(result.current.savedRoutes).toHaveLength(2));

    await act(async () => {
      await result.current.persistRouteToAccount(route('a', 'new'));
    });

    expect(api.saveRouteToAccountApi).toHaveBeenCalledWith(route('a', 'new'), 'tok');
    expect(result.current.savedRoutes.map((r) => `${r.id}:${r.title}`)).toEqual(['a:new', 'b:b']);
  });

  it('persistRouteToAccount shows an alert on failure', async () => {
    api.fetchSavedRoutesApi.mockResolvedValue([]);
    api.saveRouteToAccountApi.mockRejectedValue(new Error('Назва маршруту обов\'язкова'));
    const { result } = await renderHook(() => useSavedRoutes('tok'));
    await act(async () => {
      await result.current.persistRouteToAccount(route('x'));
    });
    expect(Alert.alert).toHaveBeenCalledWith('Помилка збереження', 'Назва маршруту обов\'язкова');
  });

  it('persistRouteToAccount is a no-op for guests', async () => {
    const { result } = await renderHook(() => useSavedRoutes(null));
    await act(async () => {
      await result.current.persistRouteToAccount(route('x'));
    });
    expect(api.saveRouteToAccountApi).not.toHaveBeenCalled();
  });

  it('deleteBookmarkedRoute removes optimistically and calls the API', async () => {
    api.fetchSavedRoutesApi.mockResolvedValue([route('a'), route('b')]);
    api.deleteSavedRouteApi.mockRejectedValue(new Error('server down'));
    const { result } = await renderHook(() => useSavedRoutes('tok'));
    await waitFor(() => expect(result.current.savedRoutes).toHaveLength(2));

    await act(async () => {
      await result.current.deleteBookmarkedRoute('a');
    });

    expect(api.deleteSavedRouteApi).toHaveBeenCalledWith('a', 'tok');
    // Even if the server call fails, the UI keeps the optimistic removal.
    expect(result.current.savedRoutes.map((r) => r.id)).toEqual(['b']);
  });
});

describe('useWalkingRoute', () => {
  const coords = [
    { latitude: 49.84, longitude: 24.03 },
    { latitude: 49.85, longitude: 24.04 },
  ];

  beforeEach(() => {
    api.computeGoogleWalkingRoute.mockResolvedValue({ coordinates: coords, stats: { distance: 1.2, duration: 15 } });
  });

  async function setup(props: { waypoints: any[]; userLocation: any; isOptimalMode?: boolean; onRouteReady?: any }) {
    const initialProps = { isOptimalMode: false, onRouteReady: undefined, ...props };
    return renderHook((p: typeof initialProps) => useWalkingRoute(p), { initialProps });
  }

  it('does nothing without waypoints', async () => {
    const { result } = await setup({ waypoints: [], userLocation: null });
    expect(result.current.routeCoordinates).toEqual([]);
    expect(result.current.routeStats).toBeNull();
    expect(api.computeGoogleWalkingRoute).not.toHaveBeenCalled();
  });

  it('routes from the user location through every waypoint but the last', async () => {
    const onRouteReady = jest.fn();
    const user = { latitude: 49.83, longitude: 24.02 };
    const { result } = await setup({ waypoints: [A, B, C], userLocation: user, isOptimalMode: true, onRouteReady });

    await waitFor(() => expect(result.current.routeStats).toEqual({ distance: 1.2, duration: 15 }));
    expect(api.computeGoogleWalkingRoute).toHaveBeenCalledWith({
      origin: user,
      destination: { latitude: C.latitude, longitude: C.longitude },
      intermediates: [A, B],
      optimizeWaypointOrder: true,
    });
    expect(result.current.routeCoordinates).toEqual(coords);
    expect(onRouteReady).toHaveBeenCalledWith(coords);
  });

  it('without a location, starts at the first waypoint', async () => {
    await setup({ waypoints: [A, B, C], userLocation: null });
    await waitFor(() => expect(api.computeGoogleWalkingRoute).toHaveBeenCalled());
    expect(api.computeGoogleWalkingRoute.mock.calls[0][0]).toMatchObject({
      origin: { latitude: A.latitude, longitude: A.longitude },
      intermediates: [B],
    });
  });

  it('skips the request for a single waypoint with no location (nothing to route)', async () => {
    const { result } = await setup({ waypoints: [A], userLocation: null });
    expect(api.computeGoogleWalkingRoute).not.toHaveBeenCalled();
    expect(result.current.routeStats).toBeNull();
  });

  it('alerts when the Routes API fails', async () => {
    api.computeGoogleWalkingRoute.mockRejectedValue(new Error('API key not valid'));
    await setup({ waypoints: [A, B], userLocation: null });
    await waitFor(() =>
      expect(Alert.alert).toHaveBeenCalledWith('Помилка маршруту', 'API key not valid'),
    );
  });

  it('ignores a stale response after unmount', async () => {
    let resolve!: (v: any) => void;
    api.computeGoogleWalkingRoute.mockReturnValue(new Promise((r) => (resolve = r)));
    const onRouteReady = jest.fn();
    const { unmount } = await setup({ waypoints: [A, B], userLocation: null, onRouteReady });
    await unmount();
    await act(async () => resolve({ coordinates: coords, stats: { distance: 1, duration: 1 } }));
    expect(onRouteReady).not.toHaveBeenCalled();
  });

  it('clearRouteData resets state', async () => {
    const { result } = await setup({ waypoints: [A, B], userLocation: null });
    await waitFor(() => expect(result.current.routeStats).not.toBeNull());
    await act(async () => result.current.clearRouteData());
    expect(result.current.routeStats).toBeNull();
    expect(result.current.routeCoordinates).toEqual([]);
  });
});
