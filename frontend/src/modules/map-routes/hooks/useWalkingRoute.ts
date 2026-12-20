import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { Coordinates, Landmark } from '../../../shared/types/landmark.types';
import { computeGoogleWalkingRoute } from '../api/routesApi';
import { RouteStats } from '../types/route.types';

interface UseWalkingRouteParams {
    waypoints: Landmark[];
    userLocation: Coordinates | null;
    isOptimalMode: boolean;
    onRouteReady?: (coordinates: Coordinates[]) => void;
}

export function useWalkingRoute({
    waypoints,
    userLocation,
    isOptimalMode,
    onRouteReady,
}: UseWalkingRouteParams) {
    const [routeStats, setRouteStats] = useState<RouteStats | null>(null);
    const [routeCoordinates, setRouteCoordinates] = useState<Coordinates[]>([]);

    useEffect(() => {
        let isCancelled = false;

        const buildRoute = async () => {
            if (waypoints.length === 0) {
                setRouteCoordinates([]);
                setRouteStats(null);
                return;
            }

            const origin = userLocation || {
                latitude: waypoints[0].latitude,
                longitude: waypoints[0].longitude,
            };

            const destinationPoint = waypoints[waypoints.length - 1];
            const destination = {
                latitude: destinationPoint.latitude,
                longitude: destinationPoint.longitude,
            };

            const intermediates = userLocation
                ? waypoints.slice(0, -1)
                : waypoints.slice(1, -1);

            if (
                origin.latitude === destination.latitude &&
                origin.longitude === destination.longitude &&
                intermediates.length === 0
            ) {
                setRouteCoordinates([]);
                setRouteStats(null);
                return;
            }

            try {
                const result = await computeGoogleWalkingRoute({
                    origin,
                    destination,
                    intermediates,
                    optimizeWaypointOrder: isOptimalMode,
                });

                if (isCancelled) return;

                setRouteCoordinates(result.coordinates);
                setRouteStats(result.stats);

                if (result.coordinates.length > 0) {
                    onRouteReady?.(result.coordinates);
                }
            } catch (error: any) {
                if (isCancelled) return;
                console.error('Routes API error:', error);
                Alert.alert('Помилка маршруту', error.message || 'Не вдалося прокласти маршрут');
            }
        };

        buildRoute();

        return () => {
            isCancelled = true;
        };
    }, [waypoints, userLocation, isOptimalMode, onRouteReady]);

    const clearRouteData = () => {
        setRouteStats(null);
        setRouteCoordinates([]);
    };

    return {
        routeStats,
        setRouteStats,
        routeCoordinates,
        clearRouteData,
    };
}