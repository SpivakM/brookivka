import { apiRequest } from '../../../shared/api/apiClient';
import {
    SendGuideMessagePayload,
    SendGuideMessageResponse,
} from '../types/aiGuide.types';

interface NearbyLandmarkItem {
    id: number;
    name: string;
    buildYear?: number;
    architectureStyle?: string;
}

export async function fetchSuggestedRoutesContext(): Promise<string> {
    try {
        const allLandmarks = await apiRequest<NearbyLandmarkItem[]>(
            '/api/landmarks/nearby?lat=49.842957&lng=24.031111&radius=3000'
        );

        if (!Array.isArray(allLandmarks) || allLandmarks.length < 2) {
            return '';
        }

        const classic = allLandmarks
            .slice(0, Math.min(4, allLandmarks.length))
            .map((l) => l.name)
            .join(' -> ');

        const historicPool = allLandmarks.filter((l) => l.buildYear || l.architectureStyle);
        const historic = (historicPool.length >= 2 ? historicPool : allLandmarks.slice(1))
            .slice(0, Math.min(3, allLandmarks.length))
            .map((l) => l.name)
            .join(' -> ');

        const expressList =
            allLandmarks.length >= 4
                ? [allLandmarks[allLandmarks.length - 1], allLandmarks[0], allLandmarks[1]]
                : allLandmarks.slice(-2);
        const express = expressList.map((l) => l.name).join(' -> ');

        return (
            `«Класична прогулянка Львовом» (${classic}); ` +
            `«Архітектурна спадщина» (${historic}); ` +
            `«Швидке знайомство з містом» (${express})`
        );
    } catch {
        return '';
    }
}

export async function sendAiGuideMessage(
    payload: SendGuideMessagePayload,
    token?: string | null
): Promise<string> {
    const data = await apiRequest<SendGuideMessageResponse>('/api/ai-guide/chat', {
        method: 'POST',
        token,
        body: payload,
    });

    return data.reply || 'Цікаве питання, але зараз не вдалося сформувати відповідь.';
}