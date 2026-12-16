'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

import { clearLocalSettingsCache } from '../lib/settingsService';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

// Synchronously check localStorage for an existing Supabase session to prevent 0-ms UI flash or infinite stalls
function getStoredSessionSync(): {
  session: Session | null;
  user: User | null;
  hasStoredToken: boolean;
  isExpired: boolean;
} {
  if (typeof window === 'undefined') {
    return { session: null, user: null, hasStoredToken: false, isExpired: false };
  }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              const expiresAt = parsed.expires_at ? Number(parsed.expires_at) * 1000 : 0;
              const now = Date.now();
              if (expiresAt && expiresAt <= now) {
                // Stored token is already expired! Clean up immediately to prevent 30s network hang.
                localStorage.removeItem(key);
                if (!sessionStorage.getItem('apatma_logout_reason')) {
                  sessionStorage.setItem('apatma_logout_reason', 'session_expired');
                }
                return { session: null, user: null, hasStoredToken: true, isExpired: true };
              }
              if (parsed.user && parsed.access_token) {
                return {
                  session: parsed as Session,
                  user: parsed.user as User,
                  hasStoredToken: true,
                  isExpired: false,
                };
              }
            }
          } catch {}
        }
      }
    }
  } catch (err) {
    console.warn('Error reading stored session synchronously:', err);
  }
  return { session: null, user: null, hasStoredToken: false, isExpired: false };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const stored = getStoredSessionSync();
    return stored.user;
  });
  const [session, setSession] = useState<Session | null>(() => {
    const stored = getStoredSessionSync();
    return stored.session;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = getStoredSessionSync();
      // If a valid stored user and session already exist, loading is immediately false
      if (stored.user && stored.session) {
        return false;
      }
      // If there is definitely no token stored, or it was expired and purged, loading is immediately false
      if (!stored.hasStoredToken || stored.isExpired) {
        return false;
      }
    }
    return true;
  });

  const syncUserSession = (user: User | null) => {
    if (typeof window !== 'undefined' && user) {
      if (user.user_metadata?.app_settings) {
        try {
          const settingsStr = JSON.stringify(user.user_metadata.app_settings);
          localStorage.setItem('apatma_app_settings_v1', settingsStr);
          localStorage.setItem(`apatma_app_settings_${user.id}`, settingsStr);
        } catch {
          // ignore
        }
      }
    }
  };

  useEffect(() => {
    let isMounted = true;

    // Strict timeout guard: Under no circumstances should auth loading hang for more than 2 seconds
    const safetyTimeout = setTimeout(() => {
      if (isMounted) {
        setLoading(false);
      }
    }, 2000);

    // 1. Fetch active session with a strict 1.8s timeout
    const fetchSession = async () => {
      try {
        const sessionPromise = supabase.auth.getSession();
        const timeoutPromise = new Promise<{ data: { session: null }; error: null }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null }, error: null }), 1800)
        );

        const { data: { session: activeSession } } = await Promise.race([sessionPromise, timeoutPromise]);

        if (!isMounted) return;

        if (activeSession) {
          const isExpired = activeSession.expires_at ? activeSession.expires_at * 1000 <= Date.now() : false;
          if (isExpired) {
            setSession(null);
            setUser(null);
            if (typeof window !== 'undefined' && !sessionStorage.getItem('apatma_logout_reason')) {
              sessionStorage.setItem('apatma_logout_reason', 'session_expired');
            }
          } else {
            setSession(activeSession);
            setUser(activeSession.user ?? null);
            syncUserSession(activeSession.user ?? null);
          }
        } else {
          // If no session returned, ensure state reflects that unless an unexpired local session was preserved
          const syncCheck = getStoredSessionSync();
          if (!syncCheck.session || syncCheck.isExpired) {
            setSession(null);
            setUser(null);
          }
        }
      } catch (err) {
        console.warn('getSession error:', err);
        if (isMounted) {
          const syncCheck = getStoredSessionSync();
          if (!syncCheck.session || syncCheck.isExpired) {
            setSession(null);
            setUser(null);
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
          clearTimeout(safetyTimeout);
        }
      }
    };

    fetchSession();

    // 2. Listen to real-time auth events (sign in, sign out, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!isMounted) return;

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
        if (typeof window !== 'undefined') {
          localStorage.removeItem('apatma_last_activity_time');
        }
        setLoading(false);
      } else if (event === 'INITIAL_SESSION') {
        if (newSession) {
          const isExpired = newSession.expires_at ? newSession.expires_at * 1000 <= Date.now() : false;
          if (!isExpired) {
            setSession(newSession);
            setUser(newSession.user ?? null);
            syncUserSession(newSession.user ?? null);
          }
        } else {
          const syncCheck = getStoredSessionSync();
          if (!syncCheck.session || syncCheck.isExpired) {
            setSession(null);
            setUser(null);
          }
        }
        setLoading(false);
      } else if (newSession) {
        const isExpired = newSession.expires_at ? newSession.expires_at * 1000 <= Date.now() : false;
        if (!isExpired) {
          setSession(newSession);
          setUser(newSession.user ?? null);
          syncUserSession(newSession.user ?? null);
        }
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('apatma_last_activity_time');
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
            localStorage.removeItem(key);
          }
        }
      }
      setUser(null);
      setSession(null);
      await Promise.race([
        supabase.auth.signOut(),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch (err) {
      console.error('Error signing out:', err);
    }
  };

  // Inactivity Auto-Logout (1 Hour = 3,600,000 ms)
  useEffect(() => {
    if (!user) return;

    const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000; // 1 hour
    const LAST_ACTIVITY_KEY = 'apatma_last_activity_time';
    let timer: NodeJS.Timeout;

    const checkInactivityAndSchedule = () => {
      if (typeof window === 'undefined') return;

      const storedLast = localStorage.getItem(LAST_ACTIVITY_KEY);
      const lastTime = storedLast ? parseInt(storedLast, 10) : Date.now();
      const elapsed = Date.now() - lastTime;

      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        console.log('User has been inactive for over 1 hour. Automatically logging out...');
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('apatma_logout_reason', 'inactivity');
        }
        signOut();
        return;
      }

      const remaining = INACTIVITY_TIMEOUT_MS - elapsed;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        console.log('1 hour inactivity timeout reached. Logging out user...');
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('apatma_logout_reason', 'inactivity');
        }
        signOut();
      }, remaining);
    };

    // Ensure initial activity timestamp is stored
    if (typeof window !== 'undefined' && !localStorage.getItem(LAST_ACTIVITY_KEY)) {
      localStorage.setItem(LAST_ACTIVITY_KEY, Date.now().toString());
    }

    checkInactivityAndSchedule();

    let lastUpdate = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      // Throttle localStorage updates to once every 10 seconds to optimize performance
      if (now - lastUpdate > 10000) {
        lastUpdate = now;
        if (typeof window !== 'undefined') {
          localStorage.setItem(LAST_ACTIVITY_KEY, now.toString());
        }
        checkInactivityAndSchedule();
      }
    };

    const activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    activityEvents.forEach((evt) => window.addEventListener(evt, handleUserActivity, { passive: true }));

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivityAndSchedule();
      }
    };
    window.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_KEY) {
        checkInactivityAndSchedule();
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      if (timer) clearTimeout(timer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, handleUserActivity));
      window.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
