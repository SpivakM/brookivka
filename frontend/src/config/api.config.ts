import { Platform } from 'react-native';
import Config from 'react-native-config';
import { API_BASE_URL } from '../shared/constants/apiConfig';
import { ENV } from '../shared/config/env';

export const API_CONFIG = {
  baseUrl: ENV.apiBaseUrl,
  googleMapsApiKey: ENV.googleMapsApiKey,
}