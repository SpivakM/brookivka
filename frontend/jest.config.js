module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest/setup.js'],
  // React Native libraries ship untranspiled ESM/Flow, so Babel must process them.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-native-google-signin|@react-navigation|react-native-.*|@mapbox)/)',
  ],
  // CI runners are slower (2 CPUs, coverage on, cold cache): the first render of a big screen
  // can take several seconds there, so allow more than Jest's default 5 s per test.
  testTimeout: 20000,
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/', '/__tests__/helpers/'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/index.ts',
    '!src/**/*.types.ts',
    '!src/navigation/types.ts',
  ],
};
