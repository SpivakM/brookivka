import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LandmarksScreen } from '../../src/modules/landmarks/screens/LandmarkScreen';
import { ThemeProvider } from '../../src/shared/context/ThemeContext';
import { AlertProvider } from '../../src/shared/context/AlertContext';
import { AuthProvider } from '../../src/shared/context/AuthContext';
import { installFetch, mockResponse } from '../helpers/fetchMock';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ name: 'Landmarks', params: {} }),
}));

const LANDMARKS = [
  { id: 1, name: 'Львівська Ратуша', description: 'Ратуша на площі Ринок', category: 'Архітектура', buildYear: 1835, latitude: 49.8418, longitude: 24.0316 },
  { id: 2, name: 'Оперний Театр', description: 'Театр опери та балету', category: 'Культура', buildYear: 1900, latitude: 49.844, longitude: 24.0263 },
];

async function renderScreen() {
  await render(
    <AuthProvider>
      <ThemeProvider>
        <AlertProvider>
          <LandmarksScreen />
        </AlertProvider>
      </ThemeProvider>
    </AuthProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

it('loads nearby landmarks from the backend and lists them', async () => {
  const fetchFn = installFetch(mockResponse({ json: LANDMARKS }));
  await renderScreen();

  expect(await screen.findByText('Львівська Ратуша')).toBeTruthy();
  expect(screen.getByText('Оперний Театр')).toBeTruthy();
  expect(fetchFn.mock.calls[0][0]).toBe('http://api.test/api/landmarks/nearby?lat=49.8418&lng=24.0316&radius=1000');
});

it('filters the list by the search box', async () => {
  installFetch(mockResponse({ json: LANDMARKS }));
  await renderScreen();
  await screen.findByText('Львівська Ратуша');

  await fireEvent.changeText(screen.getByPlaceholderText('Search Landmarks...'), 'опер');

  expect(screen.queryByText('Львівська Ратуша')).toBeNull();
  expect(screen.getByText('Оперний Театр')).toBeTruthy();
});

it('shows an empty state when nothing matches', async () => {
  installFetch(mockResponse({ json: LANDMARKS }));
  await renderScreen();
  await screen.findByText('Львівська Ратуша');

  await fireEvent.changeText(screen.getByPlaceholderText('Search Landmarks...'), 'zzz');
  expect(screen.getByText('Нічого не знайдено')).toBeTruthy();
});

it('shows the error, an alert, and retries successfully', async () => {
  installFetch(
    mockResponse({ status: 500, json: { message: 'DB down' } }),
    mockResponse({ json: LANDMARKS }),
  );
  await renderScreen();

  expect(await screen.findByText('Помилка завантаження')).toBeTruthy();
  expect(screen.getByText('DB down')).toBeTruthy();

  await fireEvent.press(screen.getByText('Зрозуміло'));
  await fireEvent.press(screen.getByText('Спробувати ще'));
  expect(await screen.findByText('Львівська Ратуша')).toBeTruthy();
});
