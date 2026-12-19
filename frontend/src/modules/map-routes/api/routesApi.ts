import polyline from '@mapbox/polyline';
import { apiRequest } from '../../../shared/api/apiClient';
import { GOOGLE_MAPS_API_KEY } from '../../../shared/config/env';
import { Coordinates, Landmark } from '../../../shared/types/landmark.types';
import { RouteItem, RouteStats } from '../types/route.types';

export async function fetchNearbyLandmarksApi(
    lat: number,
    lng: number,
    radius = 3000,
    lang = 'uk'
): Promise<Landmark[]> {
    return apiRequest<Landmark[]>(
        `/api/landmarks/nearby?lat=${lat}&lng=${lng}&radius=${radius}&lang=${encodeURIComponent(lang)}`
    );
}

export async function fetchSavedRoutesApi(token: string): Promise<RouteItem[]> {
    const data = await apiRequest<RouteItem[]>('/api/routes/saved', { token });
    return Array.isArray(data) ? data : [];
}

export async function saveRouteToAccountApi(
    routeToSave: RouteItem,
    token: string
): Promise<RouteItem> {
    return apiRequest<RouteItem>('/api/routes/saved', {
        method: 'POST',
        token,
        body: {
            id: routeToSave.id,
            title: routeToSave.title,
            distance: routeToSave.distance,
            duration: routeToSave.duration,
            rating: routeToSave.rating,
            isPreset: Boolean(routeToSave.isPreset),
            waypoints: routeToSave.waypoints || [],
        },
    });
}

export async function deleteSavedRouteApi(routeId: string, token: string): Promise<void> {
    await apiRequest(`/api/routes/saved/${encodeURIComponent(routeId)}`, {
        method: 'DELETE',
        token,
    });
}

interface ComputeWalkingRouteParams {
    origin: Coordinates;
    destination: Coordinates;
    intermediates: Landmark[];
    optimizeWaypointOrder: boolean;
}

export async function computeGoogleWalkingRoute({
    origin,
    destination,
    intermediates,
    optimizeWaypointOrder,
}: ComputeWalkingRouteParams): Promise<{ coordinates: Coordinates[]; stats: RouteStats }> {
    const requestBody: Record<string, unknown> = {
        origin: {
            location: {
                latLng: { latitude: origin.latitude, longitude: origin.longitude },
            },
        },
        destination: {
            location: {
                latLng: { latitude: destination.latitude, longitude: destination.longitude },
            },
        },
        travelMode: 'WALK',
        computeAlternativeRoutes: false,
    };

    if (intermediates.length > 0) {
        requestBody.intermediates = intermediates.map((wp) => ({
            location: {
                latLng: { latitude: wp.latitude, longitude: wp.longitude },
            },
        }));
        requestBody.optimizeWaypointOrder = optimizeWaypointOrder;
    }

    const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
            'X-Goog-FieldMask':
                'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex',
        },
        body: JSON.stringify(requestBody),
    });

    const data = await response.json();

    if (!response.ok || !data.routes || data.routes.length === 0) {
        const errMsg = data.error?.message || 'Не вдалося побудувати пішохідний маршрут';
        throw new Error(errMsg);
    }

    const route = data.routes[0];
    const decodedPoints = polyline
        .decode(route.polyline.encodedPolyline)
        .map(([latitude, longitude]) => ({
            latitude,
            longitude,
        }));

    const distanceKm = (route.distanceMeters || 0) / 1000;
    const durationSeconds = parseInt((route.duration || '0s').replace('s', ''), 10);
    const durationMinutes = Math.round(durationSeconds / 60);

    return {
        coordinates: decodedPoints,
        stats: {
            distance: distanceKm,
            duration: durationMinutes,
        },
    };
}