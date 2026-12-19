import polyline from '@mapbox/polyline';
import {
  computeGoogleWalkingRoute,
  deleteSavedRouteApi,
  fetchNearbyLandmarksApi,
  fetchSavedRoutesApi,
  saveRouteToAccountApi,
} from '../../src/modules/map-routes/api/routesApi';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';

const A = { id: 1, name: 'A', latitude: 49.84, longitude: 24.03 };
const B = { id: 2, name: 'B', latitude: 49.845, longitude: 24.035 };
const C = { id: 3, name: 'C', latitude: 49.85, longitude: 24.04 };

describe('backend route endpoints', () => {
  it('fetchNearbyLandmarksApi builds the nearby query with default radius and Ukrainian', async () => {
    const fetchFn = installFetch(mockResponse({ json: [A] }));
    await expect(fetchNearbyLandmarksApi(49.84, 24.03)).resolves.toEqual([A]);
    expect(fetchFn.mock.calls[0][0]).toBe(
      'http://api.test/api/landmarks/nearby?lat=49.84&lng=24.03&radius=3000&lang=uk',
    );
  });

  it('fetchNearbyLandmarksApi passes the requested language', async () => {
    const fetchFn = installFetch(mockResponse({ json: [] }));
    await fetchNearbyLandmarksApi(49.84, 24.03, 500, 'en');
    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/landmarks/nearby?lat=49.84&lng=24.03&radius=500&lang=en');
  });

  it('fetchSavedRoutesApi sends the token and guards against non-array bodies', async () => {
    const fetchFn = installFetch(mockResponse({ json: [{ id: 'r1' }] }), mockResponse({ json: { oops: true } }));
    await expect(fetchSavedRoutesApi('tok')).resolves.toEqual([{ id: 'r1' }]);
    await expect(fetchSavedRoutesApi('tok')).resolves.toEqual([]);
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  });

  it('saveRouteToAccountApi posts only the contract fields', async () => {
    const fetchFn = installFetch(mockResponse({ status: 201, json: { id: 'r1' } }));
    await saveRouteToAccountApi(
      { id: 'r1', title: 'Маршрут №1', distance: '1 км', duration: '12 хв', waypoints: [A], extra: 'x' } as any,
      'tok',
    );
    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/routes/saved');
    expect(fetchFn.mock.calls[0][1].method).toBe('POST');
    expect(sentBody(fetchFn)).toEqual({
      id: 'r1',
      title: 'Маршрут №1',
      distance: '1 км',
      duration: '12 хв',
      isPreset: false,
      waypoints: [A],
    });
  });

  it('saveRouteToAccountApi defaults missing waypoints to []', async () => {
    const fetchFn = installFetch(mockResponse({ json: {} }));
    await saveRouteToAccountApi({ id: 'r', title: 't', distance: '', duration: '', isPreset: true }, 'tok');
    expect(sentBody(fetchFn)).toMatchObject({ waypoints: [], isPreset: true });
  });

  it('deleteSavedRouteApi URL-encodes the route key', async () => {
    const fetchFn = installFetch(mockResponse({ json: { deleted: true } }));
    await deleteSavedRouteApi('saved/route #1', 'tok');
    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/routes/saved/saved%2Froute%20%231');
    expect(fetchFn.mock.calls[0][1].method).toBe('DELETE');
  });

  it('surfaces backend errors', async () => {
    installFetch(mockResponse({ status: 401, json: { message: 'Потрібна авторизація' } }));
    await expect(fetchSavedRoutesApi('bad')).rejects.toThrow('Потрібна авторизація');
  });
});

describe('computeGoogleWalkingRoute', () => {
  const encoded = polyline.encode([
    [49.84, 24.03],
    [49.845, 24.035],
    [49.85, 24.04],
  ]);

  const okBody = {
    routes: [{ distanceMeters: 2350, duration: '1830s', polyline: { encodedPolyline: encoded } }],
  };

  it('calls the Routes API with key, field mask and WALK mode', async () => {
    const fetchFn = installFetch(mockResponse({ json: okBody }));
    await computeGoogleWalkingRoute({ origin: A, destination: C, intermediates: [], optimizeWaypointOrder: false });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(init.headers['X-Goog-Api-Key']).toBe('test-maps-key');
    expect(init.headers['X-Goog-FieldMask']).toContain('routes.polyline.encodedPolyline');
    const body = sentBody(fetchFn);
    expect(body.travelMode).toBe('WALK');
    expect(body.origin.location.latLng).toEqual({ latitude: 49.84, longitude: 24.03 });
    expect(body.destination.location.latLng).toEqual({ latitude: 49.85, longitude: 24.04 });
    expect(body).not.toHaveProperty('intermediates');
    expect(body).not.toHaveProperty('optimizeWaypointOrder');
  });

  it('sends intermediates and the optimize flag when there are stops', async () => {
    const fetchFn = installFetch(mockResponse({ json: okBody }));
    await computeGoogleWalkingRoute({ origin: A, destination: C, intermediates: [B], optimizeWaypointOrder: true });
    const body = sentBody(fetchFn);
    expect(body.intermediates).toEqual([{ location: { latLng: { latitude: 49.845, longitude: 24.035 } } }]);
    expect(body.optimizeWaypointOrder).toBe(true);
  });

  it('decodes the polyline and converts distance/duration', async () => {
    installFetch(mockResponse({ json: okBody }));
    const result = await computeGoogleWalkingRoute({
      origin: A,
      destination: C,
      intermediates: [],
      optimizeWaypointOrder: false,
    });
    expect(result.coordinates).toEqual([
      { latitude: 49.84, longitude: 24.03 },
      { latitude: 49.845, longitude: 24.035 },
      { latitude: 49.85, longitude: 24.04 },
    ]);
    expect(result.stats).toEqual({ distance: 2.35, duration: 31 });
  });

  it('treats missing distance/duration as zero', async () => {
    installFetch(mockResponse({ json: { routes: [{ polyline: { encodedPolyline: encoded } }] } }));
    const { stats } = await computeGoogleWalkingRoute({
      origin: A,
      destination: C,
      intermediates: [],
      optimizeWaypointOrder: false,
    });
    expect(stats).toEqual({ distance: 0, duration: 0 });
  });

  it('throws the Google error message on failure', async () => {
    installFetch(mockResponse({ status: 403, json: { error: { message: 'API key not valid' } } }));
    await expect(
      computeGoogleWalkingRoute({ origin: A, destination: C, intermediates: [], optimizeWaypointOrder: false }),
    ).rejects.toThrow('API key not valid');
  });

  it('throws a friendly message when no route is returned', async () => {
    installFetch(mockResponse({ json: { routes: [] } }));
    await expect(
      computeGoogleWalkingRoute({ origin: A, destination: C, intermediates: [], optimizeWaypointOrder: false }),
    ).rejects.toThrow('Не вдалося побудувати пішохідний маршрут');
  });
});
