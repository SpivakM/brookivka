import React, { createContext, useContext, useState } from 'react';
import { useColorScheme } from 'react-native';
import { COLORS } from '../constants/theme';

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'system' | 'dark' | 'light';

export interface ThemePalette {
    mode: ThemeMode;
    background: string;
    card: string;
    inputBg: string;
    textPrimary: string;
    textSecondary: string;
    accentGold: string;
    borderBronze: string;
    borderSubtle: string;
    buttonPrimary: string;
    buttonText: string;
    headerBg: string;
    headerButtonBg: string;
}

export const DARK_THEME: ThemePalette = {
    mode: 'dark',
    background: '#0F2118',
    card: COLORS.primaryGreen,
    inputBg: 'rgba(15, 33, 24, 0.65)',
    textPrimary: COLORS.white,
    textSecondary: '#B8C4BC',
    accentGold: '#E0D0B0',
    borderBronze: COLORS.borderBronze,
    borderSubtle: 'rgba(212, 175, 55, 0.25)',
    buttonPrimary: COLORS.buttonBrown,
    buttonText: COLORS.white,
    headerBg: COLORS.primaryGreen,
    headerButtonBg: 'rgba(255, 255, 255, 0.15)',
};

export const LIGHT_THEME: ThemePalette = {
    mode: 'light',
    background: COLORS.backgroundPergament,
    card: COLORS.footerBackground,
    inputBg: COLORS.white,
    textPrimary: COLORS.textDark,
    textSecondary: COLORS.textSecondary,
    accentGold: COLORS.iconBronze,
    borderBronze: COLORS.borderBronze,
    borderSubtle: 'rgba(124, 82, 48, 0.2)',
    buttonPrimary: COLORS.buttonBrown,
    buttonText: COLORS.white,
    headerBg: COLORS.primaryGreen,
    headerButtonBg: 'rgba(255, 255, 255, 0.15)',
};

interface ThemeContextType {
    themeMode: ThemeMode;
    themePreference: ThemePreference;
    colors: ThemePalette;
    setThemeMode: (mode: ThemePreference) => void;
    toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const systemColorScheme = useColorScheme();
    const [themePreference, setThemePreference] = useState<ThemePreference>('system');

    const themeMode: ThemeMode =
        themePreference === 'system'
            ? systemColorScheme === 'light'
                ? 'light'
                : 'dark'
            : themePreference;

    const setThemeMode = (mode: ThemePreference) => {
        setThemePreference(mode);
    };

    const toggleTheme = () => {
        setThemePreference((prev) => {
            const currentEffective =
                prev === 'system' ? (systemColorScheme === 'light' ? 'light' : 'dark') : prev;
            return currentEffective === 'dark' ? 'light' : 'dark';
        });
    };

    const colors = themeMode === 'dark' ? DARK_THEME : LIGHT_THEME;

    return (
        <ThemeContext.Provider
            value={{ themeMode, themePreference, colors, setThemeMode, toggleTheme }}
        >
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = (): ThemeContextType => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme має використовуватися всередині ThemeProvider');
    }
    return context;
};