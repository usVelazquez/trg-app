import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { apiRequest, setUnauthorizedHandler, TOKEN_KEY } from '../api/client';import { AuthResponse, User } from '../types/trg';

interface AuthContextData {
    user: User | null;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (name: string, email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: React.ReactNode}) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        restoreSession();
    }, []);

    async function restoreSession() {
        try {
            const token = await SecureStore.getItemAsync(TOKEN_KEY);
            if(!token) return;

            const currentUser = await apiRequest<User>('/me');
            setUser(currentUser);
        } catch {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            setUser(null);
        } finally {
            setIsLoading(false);
        }
    }

    async function login(email:string, password: string) {
        const res = await apiRequest<AuthResponse>('/login', {
            method: 'POST',
            body: JSON.stringify({
                email,
                password,
                device_name: 'iphone-react-native',
            }),
        });

        await SecureStore.setItemAsync(TOKEN_KEY, res.token);
        setUser(res.user);
    }

    async function register(name: string, email: string, password: string) {
        const res = await apiRequest<AuthResponse>('/register', {
            method: 'POST',
            body: JSON.stringify({
                name,
                email,
                password,
                device_name: 'iphone-react-native',
            }),
        });

        await SecureStore.setItemAsync(TOKEN_KEY, res.token);
        setUser(res.user);
    }

    useEffect(() => {
        setUnauthorizedHandler(() => setUser(null));
        restoreSession();
    }, []);

    async function logout() {
        try {
            await apiRequest('/logout', { method: 'POST'});
        } catch {
            // Si el token ya había expirado (401), ignoramos el error del servidor
        } finally {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            setUser(null);
        }
    }

    return(
        <AuthContext.Provider value={{ user, isLoading, login, register, logout}}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);