import { API_BASE_URL } from '../../../shared/config/env';

/** Mirrors backend `LandmarkResponseDto` (field `matchedLandmark`). */
export interface RecognizedLandmark {
    id: number;
    name: string;
    description: string;
    fullDescription?: string | null;
    architectureStyle?: string | null;
    buildYear?: number | null;
    photoUrl?: string | null;
    photoUrls?: string[];
    category?: string | null;
    latitude: number;
    longitude: number;
    objectType?: string | null;
    distanceMeters?: number | null;
    bearingDegrees?: number | null;
    visibilityRadiusMeters?: number | null;
}

/** Mirrors backend `AiScoredCandidateDto`: one scored nearby landmark. */
export interface RecognitionCandidate {
    landmarkId: number;
    name: string;
    /** Final weighted score, 0..1. */
    score: number;
    visualScore: number;
    geoScore: number;
    headingScore: number | null;
    distanceMeters: number;
    bearingDegrees: number | null;
    objectType: string;
    matchedViewId: string | null;
}

export type RecognitionStatus = 'MATCHED' | 'UNCERTAIN' | 'NOT_FOUND';

/** Mirrors backend `RecognitionMatchResponseDto` returned by POST /api/recognition/match. */
export interface RecognitionMatchResponse {
    status: RecognitionStatus;
    requestId: string;
    matchedLandmark: RecognizedLandmark | null;
    bestMatch: RecognitionCandidate | null;
    candidates: RecognitionCandidate[];
    detectionFallback: boolean;
    modelVersion: string;
    processingMs: number;
}

export interface MatchLandmarkParams {
    photoUri: string;
    latitude: number;
    longitude: number;
    gpsAccuracyMeters?: number;
    headingDegrees?: number;
    lang?: string;
}

export async function matchLandmarkByPhoto({
    photoUri,
    latitude,
    longitude,
    gpsAccuracyMeters = 25,
    headingDegrees,
    lang = 'uk',
}: MatchLandmarkParams): Promise<RecognitionMatchResponse> {
    const normalizedUri = photoUri.startsWith('file://') ? photoUri : `file://${photoUri}`;

    const formData = new FormData();
    formData.append('image', {
        uri: normalizedUri,
        type: 'image/jpeg',
        name: 'capture.jpg',
    } as any);

    formData.append('latitude', String(latitude));
    formData.append('longitude', String(longitude));
    formData.append('gpsAccuracyMeters', String(gpsAccuracyMeters));
    formData.append('lang', lang);

    if (typeof headingDegrees === 'number' && !Number.isNaN(headingDegrees)) {
        formData.append('headingDegrees', String(headingDegrees));
    }

    const response = await fetch(`${API_BASE_URL}/api/recognition/match`, {
        method: 'POST',
        body: formData,
        headers: {
            Accept: 'application/json',
        },
    });

    if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Recognition failed (${response.status}): ${errorText}`);
    }

    return response.json();
}