import { apiRequest } from '../../../shared/api/apiClient';
import { Landmark } from '../types/landmark.types';

export const fetchNearbyLandmarks = async (
  lat = 49.8418,
  lng = 24.0316,
  radius = 1000,
  lang = 'uk'
): Promise<Landmark[]> => {
  return apiRequest<Landmark[]>(
    `/api/landmarks/nearby?lat=${lat}&lng=${lng}&radius=${radius}&lang=${encodeURIComponent(lang)}`
  );
};