import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AlertProvider, useAlert } from '../../src/shared/context/AlertContext';
import { ThemeProvider } from '../../src/shared/context/ThemeContext';

function Trigger({ type, options }: { type: any; options?: any }) {
  const { showAlert } = useAlert();
  return (
    <TouchableOpacity onPress={() => showAlert(type, 'Заголовок', 'Повідомлення', options)}>
      <Text>open</Text>
    </TouchableOpacity>
  );
}

async function setup(type: any, options?: any) {
  await render(
    <ThemeProvider>
      <AlertProvider>
        <Trigger type={type} options={options} />
      </AlertProvider>
    </ThemeProvider>,
  );
  await fireEvent.press(screen.getByText('open'));
}

describe('AlertContext + StyledAlertModal', () => {
  it('renders nothing until an alert is shown', async () => {
    await render(
      <ThemeProvider>
        <AlertProvider>
          <Trigger type="error" />
        </AlertProvider>
      </ThemeProvider>,
    );
    expect(screen.queryByText('Заголовок')).toBeNull();
  });

  it('shows title, message and the default button, and closes on press', async () => {
    await setup('error');
    expect(screen.getByText('Заголовок')).toBeTruthy();
    expect(screen.getByText('Повідомлення')).toBeTruthy();
    expect(screen.queryByText('Скасувати')).toBeNull();

    await fireEvent.press(screen.getByText('Зрозуміло'));
    expect(screen.queryByText('Заголовок')).toBeNull();
  });

  it('confirm alerts have a cancel button that does not run onConfirm', async () => {
    const onConfirm = jest.fn();
    await setup('confirm', { confirmText: 'Видалити', onConfirm });

    await fireEvent.press(screen.getByText('Скасувати'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByText('Заголовок')).toBeNull();
  });

  it('confirm button closes the alert and runs onConfirm', async () => {
    const onConfirm = jest.fn();
    await setup('confirm', { confirmText: 'Видалити', cancelText: 'Ні', onConfirm });

    expect(screen.getByText('Ні')).toBeTruthy();
    await fireEvent.press(screen.getByText('Видалити'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Заголовок')).toBeNull();
  });

  it('success alerts show a check mark badge, info alerts show none', async () => {
    await setup('success');
    expect(screen.getByText('✓')).toBeTruthy();
  });

  it('info alerts have no badge', async () => {
    await setup('info');
    expect(screen.queryByText('!')).toBeNull();
    expect(screen.queryByText('✓')).toBeNull();
  });

  it('useAlert throws outside of AlertProvider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Trigger type="error" />)).rejects.toThrow('AlertProvider');
  });
});
