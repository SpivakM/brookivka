import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { MapScreen } from '../../src/modules/map-routes/screens/MapScreen';
import * as routesApi from '../../src/modules/map-routes/api/routesApi';
import { renderScreen } from '../helpers/renderScreen';

jest.mock('../../src/modules/map-routes/api/routesApi');
const api = routesApi as jest.Mocked<typeof routesApi>;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
}));

const LANDMARKS = [
  { id: 1, name: 'Ратуша', description: 'd', latitude: 49.8418, longitude: 24.0316, buildYear: 1835, category: 'Архітектура' },
  { id: 2, name: 'Опера', description: 'd', latitude: 49.844, longitude: 24.0263, buildYear: 1900, category: 'Культура' },
  { id: 3, name: 'Собор', description: 'd', latitude: 49.8407, longitude: 24.0308, architectureStyle: 'Готика', category: 'Релігія' },
  { id: 4, name: 'Арсенал', description: 'd', latitude: 49.8425, longitude: 24.0355, category: 'Оборона' },
];

const ROUTE = {
  coordinates: [
    { latitude: 49.8418, longitude: 24.0316 },
    { latitude: 49.844, longitude: 24.0263 },
  ],
  stats: { distance: 1.24, duration: 15.4 },
};

const marker = (label: string) => screen.getByLabelText(label);

async function renderMap(options?: Parameters<typeof renderScreen>[1]) {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  await renderScreen(<MapScreen navigation={navigation} />, options);
  await screen.findByLabelText('Ратуша (1835)');
  return navigation;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  api.fetchNearbyLandmarksApi.mockResolvedValue(LANDMARKS as any);
  api.computeGoogleWalkingRoute.mockResolvedValue(ROUTE);
  api.fetchSavedRoutesApi.mockResolvedValue([]);
  api.saveRouteToAccountApi.mockImplementation(async (route) => route);
  api.deleteSavedRouteApi.mockResolvedValue({} as any);
});

describe('MapScreen: landmarks', () => {
  it('loads landmarks around Lviv in the app language and shows them as markers', async () => {
    await renderMap();
    expect(api.fetchNearbyLandmarksApi).toHaveBeenCalledWith(49.842957, 24.031111, 3000, 'uk');
    expect(marker('Опера (1900)')).toBeTruthy();
    expect(marker('Собор')).toBeTruthy(); // no year in the title when there is none
  });

  it('reloads landmarks in English when the app is in English', async () => {
    await renderScreen(<MapScreen navigation={{ navigate: jest.fn() }} />, { language: 'en' });
    await waitFor(() =>
      expect(api.fetchNearbyLandmarksApi).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 3000, 'en'),
    );
  });

  it('survives a failed landmark request', async () => {
    api.fetchNearbyLandmarksApi.mockRejectedValueOnce(new Error('offline'));
    await renderScreen(<MapScreen navigation={{ navigate: jest.fn() }} />);
    await waitFor(() => expect(screen.queryByText('Завантаження пам’яток...')).toBeNull());
    expect(screen.queryByLabelText('Ратуша (1835)')).toBeNull();
  });
});

describe('MapScreen: building a route from markers', () => {
  it('one marker starts a route and asks for one more point', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));

    expect(screen.getByText('1 т.')).toBeTruthy();
    expect(screen.getByText('Оберіть ще локацію')).toBeTruthy();
    expect(marker('#1: Ратуша')).toBeTruthy();
  });

  it('two markers build a walking route with distance and time', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));

    expect(screen.getByText('Ратуша → Опера')).toBeTruthy();
    expect(await screen.findByText('1.2 км • 15 хв')).toBeTruthy();
    expect(api.computeGoogleWalkingRoute).toHaveBeenLastCalledWith(
      expect.objectContaining({
        destination: { latitude: 49.844, longitude: 24.0263 },
        optimizeWaypointOrder: false,
      }),
    );
  });

  it('pressing a selected marker again removes it from the route', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('#1: Ратуша'));
    expect(screen.queryByText('1 т.')).toBeNull();
  });

  it('the "Optimal" switch asks Google to reorder the stops', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));
    await fireEvent.press(screen.getByText('Оптимальний'));

    await waitFor(() =>
      expect(api.computeGoogleWalkingRoute).toHaveBeenLastCalledWith(
        expect.objectContaining({ optimizeWaypointOrder: true }),
      ),
    );
  });

  it('"Select" adds the route to the picked routes as "Маршрут №1"', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));
    await screen.findByText('1.2 км • 15 хв');

    await fireEvent.press(screen.getByText('Обрати'));

    expect(screen.getByText('Обрано')).toBeTruthy();
    expect(screen.getAllByText('Маршрут №1').length).toBeGreaterThan(0); // in the list and the bar
    expect(screen.getByText('1.2 км')).toBeTruthy();
    expect(screen.getByText('• 15 хв')).toBeTruthy();
  });

  it('the trash button clears the route', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(screen.getByLabelText('Clear route'));
    expect(screen.queryByText('1 т.')).toBeNull();
  });

  it('the route bar opens the route scheme with numbered stops', async () => {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));
    await screen.findByText('1.2 км • 15 хв');

    const [barInfo] = screen.getAllByLabelText('Route scheme');
    await fireEvent.press(barInfo);

    expect(screen.getByText('Показати на карті')).toBeTruthy();
    expect(screen.getAllByText('Ратуша').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText('✕'));
    expect(screen.queryByText('Показати на карті')).toBeNull();
  });
});

describe('MapScreen: picked routes list', () => {
  async function pickOneRoute() {
    await renderMap();
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));
    await screen.findByText('1.2 км • 15 хв');
    await fireEvent.press(screen.getByText('Обрати'));
  }

  it('is empty at first', async () => {
    await renderMap();
    await fireEvent.press(screen.getByText('ОБРАНІ МАРШРУТИ'));
    expect(screen.getByText('Маршрутів ще не обрано!')).toBeTruthy();
  });

  it('renames a picked route', async () => {
    await pickOneRoute();
    await fireEvent.press(screen.getByLabelText('Rename route'));
    await fireEvent.changeText(screen.getByDisplayValue('Маршрут №1'), '  Вечірня прогулянка ');
    await fireEvent.press(screen.getByText('Зберегти'));

    expect(screen.getAllByText('Вечірня прогулянка').length).toBeGreaterThan(0);
    expect(screen.queryByText('Маршрут №1')).toBeNull();
  });

  it('deletes a picked route', async () => {
    await pickOneRoute();
    await fireEvent.press(screen.getByLabelText('Delete route'));
    expect(screen.getByText('Маршрутів ще не обрано!')).toBeTruthy();
  });
});

describe('MapScreen: search and recommended routes', () => {
  it('focusing the search shows the recommended presets', async () => {
    await renderMap();
    await fireEvent(screen.getByPlaceholderText('Пошук локацій, маршрутів...'), 'focus');

    expect(screen.getByText('Рекомендовані маршрути')).toBeTruthy();
    expect(screen.getByText('Класична прогулянка Львовом')).toBeTruthy();
    expect(screen.getByText('Архітектурна спадщина')).toBeTruthy();
    expect(screen.getByText('Швидке знайомство з містом')).toBeTruthy();
  });

  it('typing filters presets and markers', async () => {
    await renderMap();
    await fireEvent.changeText(screen.getByPlaceholderText('Пошук локацій, маршрутів...'), 'арсенал');

    // only the classic route (first 4) and the express route (last, first, second) contain Арсенал
    expect(screen.getByText('Класична прогулянка Львовом')).toBeTruthy();
    expect(screen.queryByText('Архітектурна спадщина')).toBeNull();
    expect(screen.queryByLabelText('Ратуша (1835)')).toBeNull();
    expect(marker('Арсенал')).toBeTruthy();
  });

  it('picking a preset loads its stops and adds it to the picked routes', async () => {
    await renderMap();
    await fireEvent(screen.getByPlaceholderText('Пошук локацій, маршрутів...'), 'focus');
    await fireEvent.press(screen.getByText('Класична прогулянка Львовом'));

    expect(screen.queryByText('Рекомендовані маршрути')).toBeNull();
    expect(screen.getByText('4 т.')).toBeTruthy();
    expect(screen.getAllByText('Класична прогулянка Львовом').length).toBeGreaterThan(0);
  });

  it('"Close" hides the recommendations', async () => {
    await renderMap();
    await fireEvent(screen.getByPlaceholderText('Пошук локацій, маршрутів...'), 'focus');
    await fireEvent.press(screen.getByText('✕ Закрити'));
    expect(screen.queryByText('Рекомендовані маршрути')).toBeNull();
  });
});

describe('MapScreen: filters', () => {
  it('filters markers by category and resets', async () => {
    await renderMap();
    await fireEvent.press(screen.getByLabelText('Фільтри'));
    await fireEvent.press(screen.getByText('Релігія'));
    await fireEvent.press(screen.getByText('Застосувати'));

    expect(marker('Собор')).toBeTruthy();
    expect(screen.queryByLabelText('Ратуша (1835)')).toBeNull();
    expect(screen.getByText('1')).toBeTruthy(); // filter badge

    await fireEvent.press(screen.getByLabelText('Фільтри'));
    await fireEvent.press(screen.getByText('Скинути все'));
    await fireEvent.press(screen.getByText('Застосувати'));
    expect(marker('Ратуша (1835)')).toBeTruthy();
  });

  it('can show only the points of my route', async () => {
    await renderMap();
    await fireEvent.press(marker('Опера (1900)'));
    await fireEvent.press(screen.getByLabelText('Фільтри'));
    await fireEvent.press(screen.getByText('Показувати на карті лише точки мого маршруту'));
    await fireEvent.press(screen.getByText('Застосувати'));

    expect(marker('#1: Опера')).toBeTruthy();
    expect(screen.queryByLabelText('Ратуша (1835)')).toBeNull();
  });
});

describe('MapScreen: saved routes (logged in)', () => {
  it('guests have no saved-routes star', async () => {
    await renderMap();
    expect(screen.queryByLabelText('Збережені маршрути')).toBeNull();
  });

  it('shows saved routes from the account and opens one on the map', async () => {
    api.fetchSavedRoutesApi.mockResolvedValue([
      {
        id: 'saved-1',
        title: 'Мій улюблений',
        distance: '2 км',
        duration: '25 хв',
        waypoints: [LANDMARKS[0], LANDMARKS[2]] as any,
      },
    ]);
    await renderMap({ loggedIn: true });
    await waitFor(() => expect(api.fetchSavedRoutesApi).toHaveBeenCalledWith('tok'));

    await fireEvent.press(screen.getAllByLabelText('Збережені маршрути')[0]);
    expect(screen.getByText('Мій улюблений')).toBeTruthy();

    await fireEvent.press(screen.getByText('Мій улюблений'));
    expect(screen.getByText('2 т.')).toBeTruthy();
    expect(screen.getAllByText('Мій улюблений').length).toBeGreaterThan(0); // bar title uses the saved name
  });

  it('saves the current route to the account with the star in the route bar', async () => {
    await renderMap({ loggedIn: true });
    await fireEvent.press(marker('Ратуша (1835)'));
    await fireEvent.press(marker('Опера (1900)'));
    await screen.findByText('1.2 км • 15 хв');

    const stars = screen.getAllByLabelText('Збережені маршрути');
    await fireEvent.press(stars[stars.length - 1]); // the one in the route bar

    await waitFor(() => expect(api.saveRouteToAccountApi).toHaveBeenCalled());
    const [saved, token] = api.saveRouteToAccountApi.mock.calls[0];
    expect(token).toBe('tok');
    expect(saved).toMatchObject({ title: 'Маршрут №1', distance: '1.2 км', duration: '15 хв', isPreset: false });
    expect(saved.waypoints?.map((w) => w.id)).toEqual([1, 2]);
  });

  it('the saved list says when there is nothing saved yet', async () => {
    await renderMap({ loggedIn: true });
    await fireEvent.press(screen.getAllByLabelText('Збережені маршрути')[0]);
    expect(await screen.findByText('Збережених маршрутів ще немає!')).toBeTruthy();
  });
});
