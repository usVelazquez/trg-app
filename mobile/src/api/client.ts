import * as SecureStore from 'expo-secure-store';

export const TOKEN_KEY = 'trg-sanctum-token';
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://backend.test/api/v1';

export class ApiError extends Error {
    status: number;
    errors?: Record<string, string[]>;

    constructor(message: string, status: number, errors?: Record<string,string[]>) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}

let onUnauthorizedCallBack: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
    onUnauthorizedCallBack = handler;
}

export async function apiRequest<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);

    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'aplication/json',
        ...(options.headers as Record<string, string>),
    };

    if(token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        headers,
    });

    const data = await response.json().catch(() => null);

    if(!response.ok) {
        if(response.status === 401) {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            onUnauthorizedCallBack?.();
        }
        const firstValidationError = data?.errors
        ? Object.values(data.errors).flat()[0]
        : null;

        throw new ApiError(
            (firstValidationError as string) || data?.message || 'Error en la petición', response.status,
            data?.errors
        );
    }
    return data as T;
}