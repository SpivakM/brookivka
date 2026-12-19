/**
 * @format
 */
import React from 'react';
import { render, act } from '@testing-library/react-native';
import App from '../App';

jest.useFakeTimers();

test('renders the whole app tree without crashing', async () => {
  const screen = await render(<App />);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  screen.unmount();
});
