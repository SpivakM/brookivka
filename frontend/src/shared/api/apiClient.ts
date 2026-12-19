import { API_BASE_URL } from '../config/env';

interface RequestOptions extends Omit<RequestInit, 'body'> {
    token?: string | null;
    body?: unknown;
}

export async function apiRequest<T>(
    endpoint: string,
    options: RequestOptions = {}
): Promise<T> {
    const { token, body, headers, ...restOptions } = options;

    const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(headers as Record<string, string>),
    };

    if (token) {
        requestHeaders.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...restOptions,
        headers: requestHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const errorMessage =
            data?.message || data?.error || `Помилка сервера (${response.status})`;
        throw new Error(errorMessage);
    }

    return data as T;
}