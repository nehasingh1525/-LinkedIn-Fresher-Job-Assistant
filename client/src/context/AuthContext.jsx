import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, apiJson } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api('/auth/me');
      setUser(data.user);
      const notifData = await api('/notifications').catch(() => ({ unreadCount: 0 }));
      setUnreadNotifications(notifData.unreadCount || 0);
      return data.user;
    } catch {
      setUser(null);
      setUnreadNotifications(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const res = await apiJson('/auth/login', 'POST', { email, password });
    setUser(res.user);
    return res.user;
  };

  const register = async (fullName, email, password) => {
    const res = await apiJson('/auth/register', 'POST', { fullName, email, password });
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, refreshMe, login, register, logout, unreadNotifications, setUnreadNotifications }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
