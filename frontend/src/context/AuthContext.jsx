import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, TOKEN_STORAGE_KEY } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_STORAGE_KEY))
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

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

  const refreshNotifications = useCallback(async (loggedInOverride) => {
    const hasSession = loggedInOverride ?? Boolean(user);
    if (!hasSession) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const data = await apiFetch('/notifications');
      setUnreadNotifications(data.unreadCount || 0);
    } catch {
      setUnreadNotifications(0);
    }
  }, [user]);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_STORAGE_KEY)) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    apiFetch('/auth/me', { signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setAuthLoading(false);
        if (data.user?.role === 'admin') {
          apiFetch('/revisions/pending', { signal: controller.signal })
            .then((pending) => {
              if (active) setPendingCount(pending.length);
            })
            .catch((err) => {
              if (active && err?.name !== 'AbortError') setPendingCount(0);
            });
        }
        apiFetch('/notifications', { signal: controller.signal })
          .then((notifData) => {
            if (active) setUnreadNotifications(notifData.unreadCount || 0);
          })
          .catch((err) => {
            if (active && err?.name !== 'AbortError') setUnreadNotifications(0);
          });
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        if (err?.status === 401 || err?.status === 403) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setUser(null);
          setPendingCount(0);
          setUnreadNotifications(0);
        }
        setAuthLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function persistSession(data) {
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setUser(data.user);
    setAuthLoading(false);
    refreshPendingCount(data.user?.role);
    refreshNotifications(true);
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
    persistSession(data);
    return data;
  }

  async function verifyEmail(code) {
    const data = await apiFetch('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    setUser(data.user);
    return data.user;
  }

  async function resendVerificationCode() {
    return apiFetch('/auth/resend-code', {
      method: 'POST',
    });
  }

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
    setPendingCount(0);
    setUnreadNotifications(0);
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
        unreadNotifications,
        setUnreadNotifications,
        refreshNotifications,
        verifyEmail,
        resendVerificationCode,
        updateUser,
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
