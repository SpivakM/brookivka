import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { useArScanner } from '../../src/modules/ar-scanner/hooks/useArScanner';
import { matchLandmarkByPhoto } from '../../src/modules/ar-scanner/api/recognitionApi';

jest.mock('../../src/modules/ar-scanner/api/recognitionApi');
const match = matchLandmarkByPhoto as jest.Mock;

const RATUSHA = { id: 1, name: 'Львівська Ратуша', description: '', latitude: 49.8418, longitude: 24.0316 };

const matched = (score = 0.91) => ({ status: 'MATCHED', matchedLandmark: RATUSHA, bestMatch: { score } });
const uncertain = (score = 0.7) => ({ status: 'UNCERTAIN', matchedLandmark: RATUSHA, bestMatch: { score } });
const notFound = () => ({ status: 'NOT_FOUND', matchedLandmark: null, bestMatch: null });

function fakeNavigation() {
  const listeners: Record<string, () => void> = {};
  return {
    addListener: jest.fn((event: string, cb: () => void) => {
      listeners[event] = cb;
      return jest.fn();
    }),
    emit: (event: string) => listeners[event]?.(),
  };
}

const takePhoto = jest.fn(async () => ({ path: '/tmp/frame.jpg' }));

/** Render the hook with a "mounted" camera and mark it ready. */
async function setup(opts: { navigation?: any; overlayOpen?: boolean } = {}) {
  const hook = await renderHook(
    ({ overlayOpen }: { overlayOpen: boolean }) => useArScanner(opts.navigation, overlayOpen),
    { initialProps: { overlayOpen: opts.overlayOpen ?? false } },
  );
  (hook.result.current.cameraRef as any).current = { takePhoto };
  await act(async () => hook.result.current.setIsCameraReady(true));
  return hook;
}

/** Advance fake time and let pending promises (takePhoto → match) settle. */
async function tick(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await act(async () => {});
}

let appStateListener: ((state: string) => void) | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  // The RN Jest preset mocks AppState with currentState as a jest.fn; make it a real value.
  (AppState as any).currentState = 'active';
  (AppState.addEventListener as jest.Mock).mockImplementation((_event, cb) => {
    appStateListener = cb;
    return { remove: jest.fn() };
  });
  (useCameraDevice as jest.Mock).mockReturnValue({ id: 'back' });
  (useCameraPermission as jest.Mock).mockReturnValue({ hasPermission: true, requestPermission: jest.fn() });
});

afterEach(() => {
  jest.useRealTimers();
});

it('is active when permission, device, focus and app state allow it', async () => {
  const { result } = await setup();
  expect(result.current.isCameraActive).toBe(true);
  expect(result.current.liveFrameStatus).toBe('Наведіть камеру на пам’ятку');
});

it('requests camera permission and stays inactive without it', async () => {
  const requestPermission = jest.fn();
  (useCameraPermission as jest.Mock).mockReturnValue({ hasPermission: false, requestPermission });
  const { result } = await renderHook(() => useArScanner());
  expect(requestPermission).toHaveBeenCalled();
  expect(result.current.isCameraActive).toBe(false);
});

it('is inactive without a camera device', async () => {
  (useCameraDevice as jest.Mock).mockReturnValue(undefined);
  const { result } = await renderHook(() => useArScanner());
  expect(result.current.isCameraActive).toBe(false);
});

it('sends a frame ~600 ms after the camera is ready, with the Lviv fallback GPS', async () => {
  match.mockResolvedValue(matched());
  await setup();
  await tick(599);
  expect(match).not.toHaveBeenCalled();
  await tick(1);
  expect(takePhoto).toHaveBeenCalledWith({ flash: 'off' });
  expect(match).toHaveBeenCalledWith({
    photoUri: '/tmp/frame.jpg',
    latitude: 49.8412,
    longitude: 24.0308,
    gpsAccuracyMeters: 600,
    lang: 'uk',
  });
});

it('keeps scanning every 2.5 s', async () => {
  match.mockResolvedValue(notFound());
  await setup();
  await tick(600);
  await tick(2500);
  await tick(2500);
  expect(match).toHaveBeenCalledTimes(3);
});

it('shows the landmark with a percentage badge on MATCHED', async () => {
  match.mockResolvedValue(matched(0.912));
  const { result } = await setup();
  await tick(600);
  expect(result.current.landmark).toEqual(RATUSHA);
  expect(result.current.confidenceBadge).toBe('91%');
  expect(result.current.liveFrameStatus).toBe('Знайдено: Львівська Ратуша (91%)');
});

it('marks UNCERTAIN results with "~"', async () => {
  match.mockResolvedValue(uncertain(0.7));
  const { result } = await setup();
  await tick(600);
  expect(result.current.confidenceBadge).toBe('~70%');
});

it('shows 0% when the backend sends no bestMatch score', async () => {
  match.mockResolvedValue({ status: 'MATCHED', matchedLandmark: RATUSHA, bestMatch: null });
  const { result } = await setup();
  await tick(600);
  expect(result.current.landmark).toEqual(RATUSHA);
  expect(result.current.confidenceBadge).toBe('0%');
});

it('ignores the old { landmark, confidence } shape the backend no longer sends', async () => {
  match.mockResolvedValue({ status: 'MATCHED', landmark: RATUSHA, confidence: 0.8 });
  const { result } = await setup();
  await tick(600);
  expect(result.current.landmark).toBeNull();
});

it('keeps the last landmark after one miss and clears it after two', async () => {
  match.mockResolvedValueOnce(matched()).mockResolvedValueOnce(notFound()).mockResolvedValueOnce(notFound());
  const { result } = await setup();

  await tick(600);
  expect(result.current.landmark).toEqual(RATUSHA);

  await tick(2500);
  expect(result.current.landmark).toEqual(RATUSHA);
  expect(result.current.liveFrameStatus).toBe('Наведіть камеру на пам’ятку');

  await tick(2500);
  expect(result.current.landmark).toBeNull();
  expect(result.current.confidenceBadge).toBeNull();
});

it('treats MATCHED without landmark data as a miss', async () => {
  match.mockResolvedValue({ status: 'MATCHED', matchedLandmark: null, bestMatch: { score: 0.9 } });
  const { result } = await setup();
  await tick(600);
  expect(result.current.landmark).toBeNull();
});

it('reports a connection problem when the request fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  match.mockRejectedValue(new Error('Recognition failed (502)'));
  const { result } = await setup();
  await tick(600);
  expect(result.current.liveFrameStatus).toBe('Немає зв’язку з сервером');
});

it('silently ignores "Camera is closed" errors', async () => {
  takePhoto.mockRejectedValueOnce(new Error('Camera is closed'));
  const { result } = await setup();
  await tick(600);
  expect(result.current.liveFrameStatus).toBe('Наведіть камеру на пам’ятку');
  expect(match).not.toHaveBeenCalled();
});

it('pauses automatic scanning while a detail overlay is open', async () => {
  match.mockResolvedValue(matched());
  await setup({ overlayOpen: true });
  await tick(600);
  await tick(2500);
  expect(match).not.toHaveBeenCalled();
});

it('stops the camera when the screen loses focus and resumes on focus', async () => {
  const navigation = fakeNavigation();
  const { result } = await setup({ navigation });

  await act(async () => navigation.emit('blur'));
  expect(result.current.isCameraActive).toBe(false);

  await act(async () => navigation.emit('focus'));
  expect(result.current.isCameraActive).toBe(true);
});

it('stops the camera when the app goes to background', async () => {
  const { result } = await setup();
  await act(async () => appStateListener?.('background'));
  expect(result.current.isCameraActive).toBe(false);
  await act(async () => appStateListener?.('active'));
  expect(result.current.isCameraActive).toBe(true);
});

it('does not start a second request while one is in flight', async () => {
  let resolve!: (v: any) => void;
  match.mockReturnValueOnce(new Promise((r) => (resolve = r)));
  await setup();
  await tick(600);
  await tick(2500);
  await tick(2500);
  expect(match).toHaveBeenCalledTimes(1);
  await act(async () => resolve(notFound()));
});

it('sends the app language with each frame', async () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const React = require('react');
  const { LanguageProvider } = require('../../src/shared/context/LanguageContext');
  await AsyncStorage.setItem('app_language', 'en');
  match.mockResolvedValue(notFound());

  const hook = await renderHook(() => useArScanner(), {
    wrapper: ({ children }: { children: any }) => React.createElement(LanguageProvider, null, children),
  });
  await act(async () => {});
  (hook.result.current.cameraRef as any).current = { takePhoto };
  await act(async () => hook.result.current.setIsCameraReady(true));
  await tick(600);

  expect(match).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en' }));
  AsyncStorage.__reset();
});
