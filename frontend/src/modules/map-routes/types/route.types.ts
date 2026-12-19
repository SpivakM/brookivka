import { Landmark } from '../../../shared/types/landmark.types';

export interface RouteItem {
    id: string;
    title: string;
    distance: string;
    duration: string;
    rating?: string;
    waypoints?: Landmark[];
    isPreset?: boolean;
}

export interface RouteStats {
    distance: number;
    duration: number;
}