import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SettingsScreen } from '../../src/modules/settings/screens/SettingsScreen';
import { renderScreen } from '../helpers/renderScreen';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: mockGoBack, navigate: jest.fn() }),
}));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => 'dark'),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined as any);
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as any);
});

describe('SettingsScreen', () => {
  it('shows the sections, app version and the first tip opened', async () => {
    await renderScreen(<SettingsScreen />);

    expect(screen.getByText('Налаштування')).toBeTruthy();
    expect(screen.getByText('ЗОВНІШНІЙ ВИГЛЯД')).toBeTruthy();
    expect(screen.getByText('МОЖЛИВОСТІ ЗАСТОСУНКУ')).toBeTruthy();
    expect(screen.getByText('СИСТЕМА ТА ПІДТРИМКА')).toBeTruthy();
    expect(screen.getByText('v1.0.0')).toBeTruthy();
    expect(screen.getByText(/Наведіть камеру на будівлю/)).toBeTruthy();
  });

  it('switches the theme and shows the active palette', async () => {
    await renderScreen(<SettingsScreen />);
    expect(screen.getByText(/Темна лісова/)).toBeTruthy(); // system scheme is dark

    await fireEvent.press(screen.getByText('Світла'));
    expect(screen.getByText(/Світлий пергамент/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Темна'));
    expect(screen.getByText(/Темна лісова/)).toBeTruthy();

    await fireEvent.press(screen.getByText('Авто'));
    expect(screen.getByText(/Темна лісова/)).toBeTruthy();
  });

  it('switches the whole screen to English and back', async () => {
    await renderScreen(<SettingsScreen />);

    await fireEvent.press(screen.getByText('English'));
    expect(await screen.findByText('Settings')).toBeTruthy();
    expect(screen.getByText('APPEARANCE')).toBeTruthy();

    await fireEvent.press(screen.getByText('Українська'));
    expect(await screen.findByText('Налаштування')).toBeTruthy();
  });

  it('opens one tip at a time and closes it on a second press', async () => {
    await renderScreen(<SettingsScreen />);

    await fireEvent.press(screen.getByText('Пішохідні маршрути'));
    expect(screen.getByText(/Натискайте на маркери на карті/)).toBeTruthy();
    expect(screen.queryByText(/Наведіть камеру на будівлю/)).toBeNull();

    await fireEvent.press(screen.getByText('Пішохідні маршрути'));
    expect(screen.queryByText(/Натискайте на маркери на карті/)).toBeNull();
  });

  it('opens the system settings for permissions', async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(screen.getByText('Системні дозволи'));
    expect(Linking.openSettings).toHaveBeenCalled();
  });

  it('explains when system settings cannot be opened', async () => {
    (Linking.openSettings as jest.Mock).mockRejectedValueOnce(new Error('unsupported'));
    await renderScreen(<SettingsScreen />);

    await fireEvent.press(screen.getByText('Системні дозволи'));
    expect(await screen.findByText('Не вдалося відкрити системні налаштування пристрою.')).toBeTruthy();
  });

  it('opens a support email with the subject filled in', async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(screen.getByText('Зворотний зв’язок'));

    await waitFor(() =>
      expect(Linking.openURL).toHaveBeenCalledWith(
        `mailto:support@brookivka.app?subject=${encodeURIComponent('Brookivka — Підтримка')}`,
      ),
    );
  });

  it('shows the support address when there is no mail app', async () => {
    (Linking.canOpenURL as jest.Mock).mockResolvedValueOnce(false);
    await renderScreen(<SettingsScreen />);

    await fireEvent.press(screen.getByText('Зворотний зв’язок'));
    expect(await screen.findByText(/support@brookivka\.app/)).toBeTruthy();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});
