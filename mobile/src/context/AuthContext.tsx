import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { apiRequest } from '../api/client';
import { User } from '../types/trg';

const TOKEN_KEY = 'trg_token';

interface AuthResponse {
  token?: string;
  access_token?: string;
  user: User;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updatedUser: User) => void;
  clearLocalSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const restoreSession = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!token) {
        setUser(null);
        return;
      }

      const res = await apiRequest<User | { data: User }>('/user');
      const currentUser = 'data' in res && res.data ? res.data : (res as User);
      setUser(currentUser);
    } catch {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  async function login(email: string, password: string) {
    const res = await apiRequest<AuthResponse>('/login', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim(),
        password,
        device_name: `TRG-${Platform.OS}`,
      }),
    });

    const token = res.token ?? res.access_token;
    if (!token) {
      throw new Error('El servidor no devolvió un token de acceso.');
    }

    await SecureStore.setItemAsync(TOKEN_KEY, token);
    setUser(res.user);
  }

  async function register(name: string, email: string, password: string) {
    const res = await apiRequest<AuthResponse>('/register', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        password,
        password_confirmation: password,
        device_name: `TRG-${Platform.OS}`,
      }),
    });

    const token = res.token ?? res.access_token;
    if (!token) {
      throw new Error('El servidor no devolvió un token de acceso.');
    }

    await SecureStore.setItemAsync(TOKEN_KEY, token);
    setUser(res.user);
  }

  async function logout() {
    try {
      await apiRequest('/logout', { method: 'POST' });
    } catch {
      // Si el token ya expiró en el servidor, igual limpiamos la sesión local
    } finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setUser(null);
    }
  }

  function updateUser(updatedUser: User) {
    setUser(updatedUser);
  }

  async function clearLocalSession() {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        register,
        logout,
        updateUser,
        clearLocalSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider');
  }
  return context;
}
