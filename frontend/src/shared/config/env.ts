import { Platform } from 'react-native';
import Config from 'react-native-config';

const LOCAL_FALLBACK_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:8082' : 'http://localhost:8082';

export const API_BASE_URL = Config.API_URL || LOCAL_FALLBACK_URL;
export const GOOGLE_MAPS_API_KEY = Config.GOOGLE_MAPS_API_KEY || '';

if (!Config.API_URL) {
    console.warn('[ENV] API_URL не знайдено в .env, використано локальний фолбек:', API_BASE_URL);
}

export const ENV = {
    apiBaseUrl: API_BASE_URL,
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
} as const;