export interface Coordinates {
    latitude: number;
    longitude: number;
}

export interface Landmark {
    id: number;
    name: string;
    description?: string;
    shortDescription?: string;
    category?: string;
    address?: string;
    latitude: number;
    longitude: number;
    imageUrl?: string;
    rating?: number;
    historicalPeriod?: string;
}

export type BackendLandmark = Landmark;