import { matchLandmarkByPhoto } from '../../src/modules/ar-scanner/api/recognitionApi';
import { installFetch, mockResponse } from '../helpers/fetchMock';

/**
 * Under Jest the global FormData is Node's, which stringifies RN-style file objects
 * ({ uri, type, name }). Swap in a recorder that behaves like React Native's.
 */
class RecordingFormData {
  _parts: Array<[string, unknown]> = [];
  append(name: string, value: unknown) {
    this._parts.push([name, value]);
  }
}

const originalFormData = (globalThis as any).FormData;
beforeAll(() => {
  (globalThis as any).FormData = RecordingFormData;
});
afterAll(() => {
  (globalThis as any).FormData = originalFormData;
});

const parts = (body: any): Record<string, any> => Object.fromEntries(body._parts);

describe('matchLandmarkByPhoto', () => {
  it('posts a multipart request with the photo and GPS fields', async () => {
    const fetchFn = installFetch(mockResponse({ json: { status: 'MATCHED' } }));

    const result = await matchLandmarkByPhoto({
      photoUri: '/data/user/0/cache/photo.jpg',
      latitude: 49.8418,
      longitude: 24.0316,
      gpsAccuracyMeters: 12,
      headingDegrees: 87.5,
    });

    expect(result).toEqual({ status: 'MATCHED' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('http://api.test/api/recognition/match');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Accept: 'application/json' });

    const form = parts(init.body);
    expect(form.image).toEqual({ uri: 'file:///data/user/0/cache/photo.jpg', type: 'image/jpeg', name: 'capture.jpg' });
    expect(form.latitude).toBe('49.8418');
    expect(form.longitude).toBe('24.0316');
    expect(form.gpsAccuracyMeters).toBe('12');
    expect(form.headingDegrees).toBe('87.5');
    expect(form.lang).toBe('uk');
  });

  it('sends the requested language', async () => {
    const fetchFn = installFetch(mockResponse());
    await matchLandmarkByPhoto({ photoUri: 'a.jpg', latitude: 1, longitude: 2, lang: 'en' });
    expect(parts(fetchFn.mock.calls[0][1].body).lang).toBe('en');
  });

  it('does not double-prefix file:// URIs', async () => {
    const fetchFn = installFetch(mockResponse());
    await matchLandmarkByPhoto({ photoUri: 'file:///tmp/a.jpg', latitude: 1, longitude: 2 });
    expect(parts(fetchFn.mock.calls[0][1].body).image.uri).toBe('file:///tmp/a.jpg');
  });

  it('defaults GPS accuracy to 25 m and omits a missing/NaN heading', async () => {
    const fetchFn = installFetch(mockResponse(), mockResponse());
    await matchLandmarkByPhoto({ photoUri: 'a.jpg', latitude: 1, longitude: 2 });
    await matchLandmarkByPhoto({ photoUri: 'a.jpg', latitude: 1, longitude: 2, headingDegrees: NaN });

    for (const call of fetchFn.mock.calls) {
      const form = parts(call[1].body);
      expect(form.gpsAccuracyMeters).toBe('25');
      expect(form).not.toHaveProperty('headingDegrees');
    }
  });

  it('includes status and body text in the error', async () => {
    installFetch(mockResponse({ status: 502, text: 'AI recognition service is unavailable' }));
    await expect(matchLandmarkByPhoto({ photoUri: 'a.jpg', latitude: 1, longitude: 2 })).rejects.toThrow(
      'Recognition failed (502): AI recognition service is unavailable',
    );
  });
});
