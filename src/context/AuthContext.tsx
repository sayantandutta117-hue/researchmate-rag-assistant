import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerUnauthorizedHandler, setAuthToken } from '../services/apiClient';
import { authService } from '../services/authService';
import type { User, UserPreferences } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updatePreferences: (prefs: Partial<UserPreferences> & { name?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const current = await authService.me();
      setUser(current);
    } catch {
      setUser(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
    });
    void refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const loggedIn = await authService.login(email, password);
    setUser(loggedIn);
  };

  const register = async (name: string, email: string, password: string) => {
    const created = await authService.register(name, email, password);
    setUser(created);
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const updatePreferences = async (prefs: Partial<UserPreferences> & { name?: string }) => {
    const updated = await authService.updatePreferences(prefs);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            name: prefs.name?.trim() ? prefs.name.trim() : prev.name,
            preferences: updated,
          }
        : null
    );
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updatePreferences }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
