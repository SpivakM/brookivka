/* eslint-env jest */
/**
 * Global Jest mocks for native modules.
 *
 * Native code is not available under Jest, so every library that talks to the
 * device (storage, camera, Google sign-in, maps, config) is replaced here at the
 * module boundary. Individual tests can override behaviour with
 * `jest.mocked(...)` / `mockResolvedValueOnce(...)`.
 */

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {
    API_URL: 'http://api.test',
    GOOGLE_MAPS_API_KEY: 'test-maps-key',
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  let store = {};
  const api = {
    getItem: jest.fn(async (key) => (key in store ? store[key] : null)),
    setItem: jest.fn(async (key, value) => {
      store[key] = String(value);
    }),
    removeItem: jest.fn(async (key) => {
      delete store[key];
    }),
    clear: jest.fn(async () => {
      store = {};
    }),
    getAllKeys: jest.fn(async () => Object.keys(store)),
    __reset: () => {
      store = {};
    },
  };
  return { __esModule: true, default: api, ...api };
});

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'success', data: { idToken: 'google-id-token' } })),
    signOut: jest.fn(async () => null),
  },
  GoogleSigninButton: 'GoogleSigninButton',
  statusCodes: {},
}));

jest.mock('react-native-vision-camera', () => ({
  Camera: 'Camera',
  useCameraDevice: jest.fn(() => ({ id: 'back', position: 'back' })),
  useCameraPermission: jest.fn(() => ({
    hasPermission: true,
    requestPermission: jest.fn(async () => true),
  })),
  useFrameProcessor: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  // Exposes the imperative methods screens call on the map ref.
  const MapView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      fitToCoordinates: jest.fn(),
      animateToRegion: jest.fn(),
    }));
    return React.createElement(View, props);
  });
  const Stub = (props) => React.createElement(View, props);
  // Markers get their title as an accessibility label, so tests can find and press them.
  const Marker = (props) =>
    React.createElement(View, { ...props, accessible: true, accessibilityLabel: props.title });
  return {
    __esModule: true,
    default: MapView,
    Marker,
    Polyline: Stub,
    Callout: Stub,
    PROVIDER_GOOGLE: 'google',
  };
});

jest.mock('react-native-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => React.createElement(View, props) };
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stub = ({ children }) => React.createElement(View, null, children);
  return new Proxy(
    { __esModule: true, default: Stub },
    { get: (target, prop) => (prop in target ? target[prop] : Stub) },
  );
});

// Keep test output readable: the env module warns when API_URL is missing.
jest.spyOn(console, 'warn').mockImplementation(() => {});
