import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { RegisterScreen } from '../../src/modules/auth/screens/RegisterScreen';
import { installFetch, mockResponse, sentBody } from '../helpers/fetchMock';
import { renderScreen, TEST_USER } from '../helpers/renderScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

async function fillRegister(name: string, email: string, password: string) {
  await fireEvent.changeText(screen.getByPlaceholderText('Ваше імʼя'), name);
  await fireEvent.changeText(screen.getByPlaceholderText('name@example.com'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), password);
  await fireEvent.press(screen.getByText('Зареєструватися'));
}

describe('RegisterScreen', () => {
  it('validates the name first and sends nothing', async () => {
    const fetchFn = installFetch();
    await renderScreen(<RegisterScreen />);
    await fillRegister('   ', 'a@b.com', 'secret1');

    expect(await screen.findByText('Не вказано імʼя')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects a short password', async () => {
    const fetchFn = installFetch();
    await renderScreen(<RegisterScreen />);
    await fillRegister('Анна', 'anna@example.com', '123');

    expect(await screen.findByText('Занадто короткий пароль')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('registers, greets by name and goes home from the success alert', async () => {
    const fetchFn = installFetch(
      mockResponse({ status: 201, json: { token: 'new', user: { id: 9, name: 'Анна', email: 'anna@example.com' } } }),
    );
    await renderScreen(<RegisterScreen />);
    await fillRegister(' Анна ', 'anna@example.com', 'secret1');

    expect(await screen.findByText('Акаунт створено!')).toBeTruthy();
    expect(screen.getByText('Вітаємо в Brookivka, Анна!')).toBeTruthy();
    expect(sentBody(fetchFn)).toEqual({ name: 'Анна', email: 'anna@example.com', password: 'secret1' });

    await fireEvent.press(screen.getByText('На головну'));
    expect(mockNavigate).toHaveBeenCalledWith('Entry');
  });

  it('shows the backend error when the email is taken', async () => {
    installFetch(mockResponse({ status: 409, json: { message: 'Акаунт з такою поштою вже зареєстрований' } }));
    await renderScreen(<RegisterScreen />);
    await fillRegister('Анна', 'anna@example.com', 'secret1');

    expect(await screen.findByText('Акаунт з такою поштою вже зареєстрований')).toBeTruthy();
  });

  it('registers with Google and goes home', async () => {
    installFetch(mockResponse({ json: { token: 'g', user: { id: 1, name: 'G', email: 'g@example.com' } } }));
    await renderScreen(<RegisterScreen />);

    await fireEvent.press(screen.getByText('Продовжити з Google'));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('Entry'));
  });

  it('stays quiet when Google sign-in is cancelled', async () => {
    (GoogleSignin.signIn as jest.Mock).mockRejectedValueOnce(
      Object.assign(new Error('cancelled'), { code: 'SIGN_IN_CANCELLED' }),
    );
    await renderScreen(<RegisterScreen />);

    await fireEvent.press(screen.getByText('Продовжити з Google'));
    await waitFor(() => expect(GoogleSignin.signIn).toHaveBeenCalled());
    expect(screen.queryByText('Помилка Google Auth')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('links to the login screen', async () => {
    await renderScreen(<RegisterScreen />);
    await fireEvent.press(screen.getByText('Увійти'));
    expect(mockNavigate).toHaveBeenCalledWith('Login');
  });
});

describe('ProfileView (logged-in user on the auth screens)', () => {
  async function renderProfile() {
    await renderScreen(<RegisterScreen />, { loggedIn: true });
    expect(await screen.findByText(TEST_USER.name)).toBeTruthy();
  }

  it('shows the user, initials and actions instead of the form', async () => {
    await renderProfile();
    expect(screen.getByText(TEST_USER.email)).toBeTruthy();
    expect(screen.getByText('МС')).toBeTruthy();
    expect(screen.getByText('Редагувати профіль')).toBeTruthy();
    expect(screen.queryByText('Зареєструватися')).toBeNull();
  });

  it('edits and saves the profile', async () => {
    const updated = { ...TEST_USER, name: 'Матвій С.' };
    const fetchFn = installFetch(mockResponse({ json: { message: 'ok', user: updated } }));
    await renderProfile();

    await fireEvent.press(screen.getByText('Редагувати профіль'));
    await fireEvent.changeText(screen.getByDisplayValue(TEST_USER.name), ' Матвій С. ');
    await fireEvent.press(screen.getByText('Зберегти зміни'));

    expect(await screen.findByText('Профіль оновлено')).toBeTruthy();
    expect(fetchFn.mock.calls[0][1].method).toBe('PUT');
    expect(sentBody(fetchFn)).toEqual({ name: 'Матвій С.', email: TEST_USER.email });
  });

  it('validates the edited email before saving', async () => {
    const fetchFn = installFetch();
    await renderProfile();

    await fireEvent.press(screen.getByText('Редагувати профіль'));
    await fireEvent.changeText(screen.getByDisplayValue(TEST_USER.email), 'broken');
    await fireEvent.press(screen.getByText('Зберегти зміни'));

    expect(await screen.findByText('Некоректна пошта')).toBeTruthy();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('cancel discards the edits', async () => {
    await renderProfile();
    await fireEvent.press(screen.getByText('Редагувати профіль'));
    await fireEvent.changeText(screen.getByDisplayValue(TEST_USER.name), 'Хтось інший');
    await fireEvent.press(screen.getByText('Скасувати'));

    expect(screen.getByText('Редагувати профіль')).toBeTruthy();
    await fireEvent.press(screen.getByText('Редагувати профіль'));
    expect(screen.getByDisplayValue(TEST_USER.name)).toBeTruthy();
  });

  it('logs out only after confirmation', async () => {
    await renderProfile();

    await fireEvent.press(screen.getByText('Вийти з акаунта'));
    await fireEvent.press(screen.getByText('Залишитись'));
    expect(screen.getByText(TEST_USER.name)).toBeTruthy();

    await fireEvent.press(screen.getByText('Вийти з акаунта'));
    await fireEvent.press(screen.getByText('Вийти'));
    expect(await screen.findByText('Зареєструватися')).toBeTruthy();
    expect(GoogleSignin.signOut).toHaveBeenCalled();
  });

  it('deletes the account after confirmation', async () => {
    const fetchFn = installFetch(mockResponse({ json: { message: 'deleted' } }));
    await renderProfile();

    await fireEvent.press(screen.getByText('Видалити акаунт'));
    await fireEvent.press(screen.getByText('Видалити'));

    expect(await screen.findByText('Акаунт видалено')).toBeTruthy();
    expect(fetchFn.mock.calls[0][1].method).toBe('DELETE');
  });

  it('reports a failed deletion and keeps the user logged in', async () => {
    installFetch(mockResponse({ status: 500, json: { message: 'DB down' } }));
    await renderProfile();

    await fireEvent.press(screen.getByText('Видалити акаунт'));
    await fireEvent.press(screen.getByText('Видалити'));

    expect(await screen.findByText('Помилка видалення')).toBeTruthy();
    expect(screen.getByText('DB down')).toBeTruthy();
  });
});
