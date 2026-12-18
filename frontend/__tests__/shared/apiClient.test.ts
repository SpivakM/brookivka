import { apiRequest } from '../../src/shared/api/apiClient';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';

describe('apiRequest', () => {
  it('prefixes the endpoint with API_URL from config and returns parsed JSON', async () => {
    const fetchFn = installFetch(mockResponse({ json: [{ id: 1 }] }));

    const data = await apiRequest<{ id: number }[]>('/api/landmarks');

    expect(data).toEqual([{ id: 1 }]);
    expect(fetchFn).toHaveBeenCalledWith(
      'http://api.test/api/landmarks',
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' }, body: undefined }),
    );
  });

  it('serialises the body and forwards method and extra headers', async () => {
    const fetchFn = installFetch(mockResponse({ json: { ok: true } }));

    await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'a@b.com', password: 'secret1' },
      headers: { 'X-Trace': 'abc' },
    });

    const [, init] = fetchFn.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Trace': 'abc' });
    expect(sentBody(fetchFn)).toEqual({ email: 'a@b.com', password: 'secret1' });
  });

  it('adds a Bearer token when one is given', async () => {
    const fetchFn = installFetch(mockResponse());
    await apiRequest('/api/auth/me', { token: 'tok-123' });
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok-123');
  });

  it.each([null, undefined, ''])('omits Authorization for token=%p', async (token) => {
    const fetchFn = installFetch(mockResponse());
    await apiRequest('/x', { token });
    expect(fetchFn.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it('does not leak the token option into fetch init', async () => {
    const fetchFn = installFetch(mockResponse());
    await apiRequest('/x', { token: 't' });
    expect(fetchFn.mock.calls[0][1]).not.toHaveProperty('token');
  });

  it('throws the backend "message" on error responses', async () => {
    installFetch(mockResponse({ status: 409, json: { message: 'Акаунт вже зареєстрований' } }));
    await expect(apiRequest('/api/auth/register')).rejects.toThrow('Акаунт вже зареєстрований');
  });

  it('falls back to the "error" field (Spring default error body)', async () => {
    installFetch(mockResponse({ status: 400, json: { error: 'Bad Request' } }));
    await expect(apiRequest('/x')).rejects.toThrow('Bad Request');
  });

  it('uses a generic message with the status code when the body has no message', async () => {
    installFetch(mockResponse({ status: 502, invalidJson: true }));
    await expect(apiRequest('/x')).rejects.toThrow('Помилка сервера (502)');
  });

  it('returns {} for a successful response without a JSON body', async () => {
    installFetch(mockResponse({ status: 200, invalidJson: true }));
    await expect(apiRequest('/x')).resolves.toEqual({});
  });

  it('propagates network failures', async () => {
    (globalThis as any).fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await expect(apiRequest('/x')).rejects.toThrow('Network request failed');
  });
});
