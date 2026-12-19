/** Renders a screen inside every app provider, the way App.tsx does. */
import React from 'react';
import { render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../../src/shared/context/AuthContext';
import { LanguageProvider } from '../../src/shared/context/LanguageContext';
import { ThemeProvider } from '../../src/shared/context/ThemeContext';
import { AlertProvider } from '../../src/shared/context/AlertContext';
import { RoutesProvider } from '../../src/shared/context/RoutesContext';

export const TEST_USER = { id: 7, name: 'Матвій Співак', email: 'matvii@example.com' };

interface Options {
  /** Start logged in as TEST_USER with token "tok". */
  loggedIn?: boolean;
  /** Start with this app language saved. */
  language?: 'uk' | 'en';
}

export async function renderScreen(ui: React.ReactElement, { loggedIn = false, language }: Options = {}) {
  const storage = AsyncStorage as any;
  storage.__reset();
  if (loggedIn) {
    await storage.setItem('@brookivka_auth_token', 'tok');
    await storage.setItem('@brookivka_auth_user', JSON.stringify(TEST_USER));
  }
  if (language) {
    await storage.setItem('app_language', language);
  }

  return render(
    <AuthProvider>
      <LanguageProvider>
        <ThemeProvider>
          <AlertProvider>
            <RoutesProvider>{ui}</RoutesProvider>
          </AlertProvider>
        </ThemeProvider>
      </LanguageProvider>
    </AuthProvider>,
  );
}
