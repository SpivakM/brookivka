import { Landmark } from '../../../shared/types/landmark.types';
import { RouteItem } from '../types/route.types';

export interface LandmarkWithMeta extends Landmark {
    fullDescription?: string;
    architectureStyle?: string;
    buildYear?: number;
    photoUrl?: string;
}

export const estimateWalkStats = (points: LandmarkWithMeta[]) => {
    if (points.length < 2) return { distance: '0.5 км', duration: '10 хв' };

    let totalKm = 0;
    for (let i = 0; i < points.length - 1; i++) {
        const dLat = (points[i + 1].latitude - points[i].latitude) * 111;
        const dLng =
            (points[i + 1].longitude - points[i].longitude) *
            111 *
            Math.cos((points[i].latitude * Math.PI) / 180);
        totalKm += Math.sqrt(dLat * dLat + dLng * dLng) * 1.25;
    }

    const minutes = Math.max(5, Math.round((totalKm / 4.5) * 60));
    return {
        distance: `${totalKm.toFixed(1)} км`,
        duration: `${minutes} хв`,
    };
};

export const buildPresetRoutes = (allLandmarks: LandmarkWithMeta[]): RouteItem[] => {
    if (allLandmarks.length < 2) return [];

    const presets: RouteItem[] = [];

    const classicWaypoints = allLandmarks.slice(0, Math.min(4, allLandmarks.length));
    if (classicWaypoints.length >= 2) {
        const stats = estimateWalkStats(classicWaypoints);
        presets.push({
            id: 'preset-classic',
            title: 'Класична прогулянка Львовом',
            distance: stats.distance,
            duration: stats.duration,
            rating: '4.9',
            waypoints: classicWaypoints,
            isPreset: true,
        });
    }

    const historicPool = allLandmarks.filter((l) => l.buildYear || l.architectureStyle);
    const historicWaypoints = (historicPool.length >= 2 ? historicPool : allLandmarks.slice(1)).slice(
        0,
        Math.min(3, allLandmarks.length)
    );
    if (historicWaypoints.length >= 2) {
        const stats = estimateWalkStats(historicWaypoints);
        presets.push({
            id: 'preset-architecture',
            title: 'Архітектурна спадщина',
            distance: stats.distance,
            duration: stats.duration,
            rating: '4.8',
            waypoints: historicWaypoints,
            isPreset: true,
        });
    }

    const shortWaypoints =
        allLandmarks.length >= 4
            ? [allLandmarks[allLandmarks.length - 1], allLandmarks[0], allLandmarks[1]]
            : allLandmarks.slice(-2);
    if (shortWaypoints.length >= 2) {
        const stats = estimateWalkStats(shortWaypoints);
        presets.push({
            id: 'preset-express',
            title: 'Швидке знайомство з містом',
            distance: stats.distance,
            duration: stats.duration,
            rating: '4.8',
            waypoints: shortWaypoints,
            isPreset: true,
        });
    }

    return presets;
};

export const extractLandmarkTags = (item: LandmarkWithMeta): string[] => {
    const rawValues = [item.category, item.architectureStyle].filter(Boolean) as string[];
    const tags: string[] = [];

    rawValues.forEach((raw) => {
        raw
            .split(/[/,;]+/)
            .map((part) => part.trim())
            .filter(Boolean)
            .forEach((cleanTag) => {
                if (!tags.includes(cleanTag)) {
                    tags.push(cleanTag);
                }
            });
    });

    return tags;
};

export const isSameWaypoints = (a?: Landmark[], b?: Landmark[]): boolean => {
    if (!a || !b || a.length !== b.length) return false;
    return a.every((wp, index) => wp.id === b[index].id);
};

export const getNextRouteNumber = (routes: RouteItem[]): number => {
    let maxNumber = 0;

    routes.forEach((r) => {
        const match = r.title.trim().match(/^Маршрут №(\d+)$/i);
        if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNumber) {
                maxNumber = num;
            }
        }
    });

    return maxNumber + 1;
};