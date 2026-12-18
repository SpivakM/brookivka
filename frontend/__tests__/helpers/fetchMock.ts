/** Small helpers for stubbing global fetch in tests. */

export interface MockResponseInit {
  status?: number;
  json?: unknown;
  text?: string;
  /** Make response.json() reject (non-JSON body). */
  invalidJson?: boolean;
}

export function mockResponse({ status = 200, json, text, invalidJson }: MockResponseInit = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn(() =>
      invalidJson ? Promise.reject(new SyntaxError('Unexpected token')) : Promise.resolve(json ?? {}),
    ),
    text: jest.fn(() => Promise.resolve(text ?? JSON.stringify(json ?? {}))),
  } as unknown as Response;
}

export function installFetch(...responses: Response[]) {
  const fn = jest.fn();
  responses.forEach((r) => fn.mockResolvedValueOnce(r));
  (globalThis as any).fetch = fn;
  return fn as jest.Mock;
}

/** Parse the JSON body that was passed to fetch for call `n`. */
export function sentBody(fetchFn: jest.Mock, n = 0) {
  const body = fetchFn.mock.calls[n][1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : body;
}
