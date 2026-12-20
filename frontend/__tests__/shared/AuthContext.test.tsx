import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { AuthProvider, useAuth } from '../../src/shared/context/AuthContext';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';

const TOKEN_KEY = '@brookivka_auth_token';
const USER_KEY = '@brookivka_auth_user';
const USER = { id: 7, name: 'Матвій', email: 'matvii@example.com' };

const storage = AsyncStorage as unknown as {
  getItem: jest.Mock;
  setItem: jest.Mock;
  removeItem: jest.Mock;
  __reset: () => void;
};

const wrapper = ({ children }: { children: React.ReactNode }) => <AuthProvider>{children}</AuthProvider>;

async function renderAuth() {
  const hook = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(hook.result.current.isInitializing).toBe(false));
  return hook;
}

beforeEach(() => {
  storage.__reset();
  jest.clearAllMocks();
});

describe('session restore', () => {
  it('starts logged out when storage is empty', async () => {
    const { result } = await renderAuth();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
  });

  it('restores token and user saved by a previous run', async () => {
    await storage.setItem(TOKEN_KEY, 'saved-token');
    await storage.setItem(USER_KEY, JSON.stringify(USER));

    const { result } = await renderAuth();
    expect(result.current.token).toBe('saved-token');
    expect(result.current.user).toEqual(USER);
  });

  it('ignores a half-saved session (token without user)', async () => {
    await storage.setItem(TOKEN_KEY, 'saved-token');
    const { result } = await renderAuth();
    expect(result.current.token).toBeNull();
  });

  it('finishes initialising even if storage throws or holds corrupt JSON', async () => {
    await storage.setItem(TOKEN_KEY, 't');
    await storage.setItem(USER_KEY, '{not json');
    const { result } = await renderAuth();
    expect(result.current.user).toBeNull();

    storage.getItem.mockRejectedValueOnce(new Error('disk error'));
    const second = await renderAuth();
    expect(second.result.current.user).toBeNull();
  });
});

describe('login / register', () => {
  it('login trims the email, stores the session and toggles isLoading', async () => {
    const fetchFn = installFetch(mockResponse({ json: { token: 'tok-1', user: USER } }));
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.login('  matvii@example.com ', 'secret1');
    });

    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/auth/login');
    expect(sentBody(fetchFn)).toEqual({ email: 'matvii@example.com', password: 'secret1' });
    expect(result.current.token).toBe('tok-1');
    expect(result.current.user).toEqual(USER);
    expect(result.current.isLoading).toBe(false);
    expect(await storage.getItem(TOKEN_KEY)).toBe('tok-1');
    expect(JSON.parse(await storage.getItem(USER_KEY))).toEqual(USER);
  });

  it('login accepts legacy { accessToken, id, name } responses', async () => {
    installFetch(mockResponse({ json: { accessToken: 'legacy', id: 3, name: 'Old' } }));
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.login('old@example.com', 'secret1');
    });
    expect(result.current.token).toBe('legacy');
    expect(result.current.user).toEqual({ id: 3, name: 'Old', email: 'old@example.com' });
  });

  it('login derives a name from the email when the backend sends none', async () => {
    installFetch(mockResponse({ json: { token: 't' } }));
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.login('anna@example.com', 'secret1');
    });
    expect(result.current.user?.name).toBe('anna');
  });

  it('failed login keeps the user logged out and resets isLoading', async () => {
    installFetch(mockResponse({ status: 401, json: { message: 'Неправильний пароль' } }));
    const { result } = await renderAuth();

    await act(async () => {
      await expect(result.current.login('a@b.com', 'wrong12')).rejects.toThrow('Неправильний пароль');
    });

    expect(result.current.user).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('register sends trimmed name/email and uses the name as fallback', async () => {
    const fetchFn = installFetch(mockResponse({ status: 201, json: { token: 'new' } }));
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.register('  Матвій ', ' m@example.com ', 'secret1');
    });

    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/auth/register');
    expect(sentBody(fetchFn)).toEqual({ name: 'Матвій', email: 'm@example.com', password: 'secret1' });
    expect(result.current.user).toEqual({ id: undefined, name: 'Матвій', email: 'm@example.com' });
  });
});

describe('Google sign-in', () => {
  it('exchanges the Google idToken for a backend session', async () => {
    const fetchFn = installFetch(mockResponse({ json: { token: 'g-tok', user: USER } }));
    const { result } = await renderAuth();

    await act(async () => {
      await result.current.loginWithGoogle();
    });

    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
    expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/auth/google');
    expect(sentBody(fetchFn)).toEqual({ idToken: 'google-id-token' });
    expect(result.current.token).toBe('g-tok');
  });

  it('fails without calling the backend when Google returns no idToken', async () => {
    const fetchFn = installFetch();
    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({ type: 'cancelled', data: null });
    const { result } = await renderAuth();

    await act(async () => {
      await expect(result.current.loginWithGoogle()).rejects.toThrow('Не вдалося отримати токен від Google');
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
  });

  it('a failing pre-sign-in signOut does not block sign-in', async () => {
    installFetch(mockResponse({ json: { token: 'g', user: USER } }));
    (GoogleSignin.signOut as jest.Mock).mockRejectedValueOnce(new Error('not signed in'));
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.loginWithGoogle();
    });
    expect(result.current.token).toBe('g');
  });
});

describe('profile management', () => {
  async function loggedIn() {
    await storage.setItem(TOKEN_KEY, 'tok');
    await storage.setItem(USER_KEY, JSON.stringify(USER));
    jest.clearAllMocks();
    return renderAuth();
  }

  it('updateProfile requires a session', async () => {
    const { result } = await renderAuth();
    await expect(result.current.updateProfile({ name: 'X' })).rejects.toThrow('Сесія не знайдена');
  });

  it('updateProfile sends PUT with the token and stores the returned user', async () => {
    const updated = { ...USER, name: 'Новий' };
    const fetchFn = installFetch(mockResponse({ json: { message: 'ok', user: updated } }));
    const { result } = await loggedIn();

    await act(async () => {
      await result.current.updateProfile({ name: 'Новий', email: USER.email });
    });

    expect(fetchFn.mock.calls[0][1].method).toBe('PUT');
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(result.current.user).toEqual(updated);
    expect(JSON.parse(await storage.getItem(USER_KEY))).toEqual(updated);
  });

  it('updateProfile keeps the old user when the response has none', async () => {
    installFetch(mockResponse({ json: { message: 'ok' } }));
    const { result } = await loggedIn();
    await act(async () => {
      await result.current.updateProfile({ name: 'Ignored' });
    });
    expect(result.current.user).toEqual(USER);
  });

  it('deleteAccount calls DELETE and clears the session', async () => {
    const fetchFn = installFetch(mockResponse({ json: { message: 'deleted' } }));
    const { result } = await loggedIn();

    await act(async () => {
      await result.current.deleteAccount();
    });

    expect(fetchFn.mock.calls[0][1].method).toBe('DELETE');
    expect(result.current.user).toBeNull();
    expect(await storage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('deleteAccount keeps the session if the backend refuses', async () => {
    installFetch(mockResponse({ status: 500, json: { message: 'boom' } }));
    const { result } = await loggedIn();
    await act(async () => {
      await expect(result.current.deleteAccount()).rejects.toThrow('boom');
    });
    expect(result.current.token).toBe('tok');
  });

  it('deleteAccount without a token just clears local data', async () => {
    const fetchFn = installFetch();
    const { result } = await renderAuth();
    await act(async () => {
      await result.current.deleteAccount();
    });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(storage.removeItem).toHaveBeenCalledWith(TOKEN_KEY);
  });

  it('logout signs out of Google and clears storage', async () => {
    const { result } = await loggedIn();
    await act(async () => {
      await result.current.logout();
    });
    expect(GoogleSignin.signOut).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(await storage.getItem(USER_KEY)).toBeNull();
  });
});

it('useAuth throws outside of AuthProvider', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(renderHook(() => useAuth())).rejects.toThrow('useAuth має використовуватися всередині AuthProvider');
});
