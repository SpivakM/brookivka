import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import {
    deleteSavedRouteApi,
    fetchSavedRoutesApi,
    saveRouteToAccountApi,
} from '../api/routesApi';
import { RouteItem } from '../types/route.types';

export function useSavedRoutes(token: string | null, onSessionClear?: () => void) {
    const [savedRoutes, setSavedRoutes] = useState<RouteItem[]>([]);
    const [isLoadingSaved, setIsLoadingSaved] = useState(false);

    const loadSavedRoutes = useCallback(async () => {
        if (!token) {
            setSavedRoutes([]);
            onSessionClear?.();
            return;
        }

        try {
            setIsLoadingSaved(true);
            const data = await fetchSavedRoutesApi(token);
            setSavedRoutes(data);
        } catch (error) {
            console.error('Не вдалося завантажити збережені маршрути:', error);
        } finally {
            setIsLoadingSaved(false);
        }
    }, [token, onSessionClear]);

    useEffect(() => {
        loadSavedRoutes();
    }, [loadSavedRoutes]);

    const isRouteBookmarked = useCallback(
        (route: RouteItem) => savedRoutes.some((saved) => saved.id === route.id),
        [savedRoutes]
    );

    const persistRouteToAccount = async (routeToSave: RouteItem) => {
        if (!token) return;

        try {
            const savedItem = await saveRouteToAccountApi(routeToSave, token);
            setSavedRoutes((prev) => {
                const filtered = prev.filter((r) => r.id !== savedItem.id);
                return [savedItem, ...filtered];
            });
        } catch (error: any) {
            Alert.alert('Помилка збереження', error.message || 'Спробуйте ще раз');
        }
    };

    const deleteBookmarkedRoute = async (routeId: string) => {
        setSavedRoutes((prev) => prev.filter((r) => r.id !== routeId));
        if (!token) return;

        try {
            await deleteSavedRouteApi(routeId, token);
        } catch (error) {
            console.error('Помилка видалення збереженого маршруту:', error);
        }
    };

    return {
        savedRoutes,
        isLoadingSaved,
        isRouteBookmarked,
        persistRouteToAccount,
        deleteBookmarkedRoute,
    };
}