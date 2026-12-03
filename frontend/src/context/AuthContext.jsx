import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, TOKEN_STORAGE_KEY } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  );
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPendingCount = useCallback(async (roleOverride) => {
    const role = roleOverride ?? user?.role;
    if (role !== 'admin') {
      setPendingCount(0);
      return;
    }
    try {
      const pending = await apiFetch('/revisions/pending');
      setPendingCount(pending.length);
    } catch {
      setPendingCount(0);
    }
  }, [user?.role]);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_STORAGE_KEY)) {
      return;
    }

    let active = true;

    apiFetch('/auth/me')
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setAuthLoading(false);
        if (data.user?.role === 'admin') {
          apiFetch('/revisions/pending')
            .then((pending) => {
              if (active) setPendingCount(pending.length);
            })
            .catch(() => {
              if (active) setPendingCount(0);
            });
        }
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setUser(null);
        setPendingCount(0);
        setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function persistSession(data) {
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setUser(data.user);
    setAuthLoading(false);
    refreshPendingCount(data.user?.role);
    return data.user;
  }

  async function login(email, password) {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return persistSession(data);
  }

  async function register(username, email, password) {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
    return persistSession(data);
  }

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
    setPendingCount(0);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        login,
        register,
        logout,
        pendingCount,
        setPendingCount,
        refreshPendingCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
