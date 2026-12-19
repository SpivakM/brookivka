import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { LoginScreen } from '../../src/modules/auth/screens/LoginScreen';
import { AuthProvider } from '../../src/shared/context/AuthContext';
import { ThemeProvider } from '../../src/shared/context/ThemeContext';
import { AlertProvider } from '../../src/shared/context/AlertContext';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));

async function renderLogin() {
  await render(
    <AuthProvider>
      <ThemeProvider>
        <AlertProvider>
          <LoginScreen />
        </AlertProvider>
      </ThemeProvider>
    </AuthProvider>,
  );
}

async function fillAndSubmit(email: string, password: string) {
  await fireEvent.changeText(screen.getByPlaceholderText('name@example.com'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), password);
  await fireEvent.press(screen.getByText('Увійти в акаунт'));
}

beforeEach(() => {
  jest.clearAllMocks();
});

it('blocks submit and explains an invalid email', async () => {
  const fetchFn = installFetch();
  await renderLogin();
  await fillAndSubmit('not-an-email', 'secret1');

  expect(await screen.findByText('Некоректна пошта')).toBeTruthy();
  expect(fetchFn).not.toHaveBeenCalled();
});

it('asks for a password when it is empty', async () => {
  const fetchFn = installFetch();
  await renderLogin();
  await fillAndSubmit('user@example.com', '   ');

  expect(await screen.findByText('Не введено пароль')).toBeTruthy();
  expect(fetchFn).not.toHaveBeenCalled();
});

it('logs in and navigates to Entry on success', async () => {
  const fetchFn = installFetch(
    mockResponse({ json: { token: 't', user: { id: 1, name: 'U', email: 'user@example.com' } } }),
  );
  await renderLogin();
  await fillAndSubmit('user@example.com', 'secret1');

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('Entry'));
  expect(sentBody(fetchFn)).toEqual({ email: 'user@example.com', password: 'secret1' });
});

it('shows the backend error message when login fails', async () => {
  installFetch(mockResponse({ status: 401, json: { message: 'Неправильний пароль або акаунт прив\'язаний до Google' } }));
  await renderLogin();
  await fillAndSubmit('user@example.com', 'wrong12');

  expect(await screen.findByText('Помилка входу')).toBeTruthy();
  expect(screen.getByText('Неправильний пароль або акаунт прив\'язаний до Google')).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
});

it('does not show an error when the user cancels Google sign-in', async () => {
  const cancelled = Object.assign(new Error('cancelled'), { code: 'SIGN_IN_CANCELLED' });
  (GoogleSignin.signIn as jest.Mock).mockRejectedValueOnce(cancelled);
  await renderLogin();

  await fireEvent.press(screen.getByText('Увійти через Google'));
  await waitFor(() => expect(GoogleSignin.signIn).toHaveBeenCalled());
  expect(screen.queryByText('Помилка Google Auth')).toBeNull();
});

it('shows an error for other Google failures', async () => {
  (GoogleSignin.signIn as jest.Mock).mockRejectedValueOnce(new Error('DEVELOPER_ERROR'));
  await renderLogin();

  await fireEvent.press(screen.getByText('Увійти через Google'));
  expect(await screen.findByText('Помилка Google Auth')).toBeTruthy();
});
