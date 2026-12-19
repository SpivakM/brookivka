export interface ChatMessage {
    id: string;
    sender: 'user' | 'ai';
    text: string;
}

export interface SendGuideMessagePayload {
    landmarkName: string;
    context: string;
    userMessage: string;
    suggestedRoutesContext: string;
    language?: string;
}

export interface SendGuideMessageResponse {
    reply?: string;
}

export interface AIGuideRouteParams {
    landmarkId?: number | string;
    landmarkName?: string;
    initialContext?: string;
    imageUri?: string;
}