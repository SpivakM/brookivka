import { fetchSuggestedRoutesContext, sendAiGuideMessage } from '../../src/modules/ai-guide/api/aiGuideApi';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';

const names = (...list: string[]) => list.map((name, i) => ({ id: i + 1, name }));

describe('sendAiGuideMessage', () => {
  const payload = {
    landmarkName: 'Ратуша',
    context: 'Опис',
    userMessage: 'Коли збудували?',
    suggestedRoutesContext: '',
  };

  it('posts the payload with the token and returns the reply', async () => {
    const fetchFn = installFetch(mockResponse({ json: { reply: 'У 1835 році.' } }));
    await expect(sendAiGuideMessage(payload, 'tok')).resolves.toBe('У 1835 році.');
    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/ai-guide/chat');
    expect(fetchFn.mock.calls[0][1].method).toBe('POST');
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(sentBody(fetchFn)).toEqual(payload);
  });

  it('works for guests (no token)', async () => {
    const fetchFn = installFetch(mockResponse({ json: { reply: 'ok' } }));
    await sendAiGuideMessage(payload);
    expect(fetchFn.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it('falls back to a default text when reply is empty', async () => {
    installFetch(mockResponse({ json: { reply: '' } }));
    await expect(sendAiGuideMessage(payload)).resolves.toMatch(/не вдалося сформувати відповідь/);
  });

  it('propagates server errors to the screen', async () => {
    installFetch(mockResponse({ status: 500, json: { message: 'GROQ_API_KEY не налаштовано!' } }));
    await expect(sendAiGuideMessage(payload)).rejects.toThrow('GROQ_API_KEY');
  });
});

describe('fetchSuggestedRoutesContext', () => {
  it('describes the three preset routes', async () => {
    const fetchFn = installFetch(mockResponse({ json: names('A', 'B', 'C', 'D', 'E') }));
    const text = await fetchSuggestedRoutesContext();

    expect(fetchFn.mock.calls[0][0]).toContain('/api/landmarks/nearby?lat=49.842957&lng=24.031111&radius=3000');
    expect(text).toBe(
      '«Класична прогулянка Львовом» (A -> B -> C -> D); ' +
        '«Архітектурна спадщина» (B -> C -> D); ' +
        '«Швидке знайомство з містом» (E -> A -> B)',
    );
  });

  it('prefers landmarks with year/style for the architecture route', async () => {
    installFetch(
      mockResponse({
        json: [
          { id: 1, name: 'A' },
          { id: 2, name: 'B', buildYear: 1600 },
          { id: 3, name: 'C' },
          { id: 4, name: 'D', architectureStyle: 'Бароко' },
        ],
      }),
    );
    expect(await fetchSuggestedRoutesContext()).toContain('«Архітектурна спадщина» (B -> D)');
  });

  it('uses the last two for the express route when there are fewer than four', async () => {
    installFetch(mockResponse({ json: names('A', 'B', 'C') }));
    expect(await fetchSuggestedRoutesContext()).toContain('«Швидке знайомство з містом» (B -> C)');
  });

  it.each([[[]], [names('Only')], [{ not: 'an array' }]])('returns "" for %p', async (json) => {
    installFetch(mockResponse({ json }));
    await expect(fetchSuggestedRoutesContext()).resolves.toBe('');
  });

  it('returns "" when the backend is unreachable', async () => {
    (globalThis as any).fetch = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(fetchSuggestedRoutesContext()).resolves.toBe('');
  });
});
