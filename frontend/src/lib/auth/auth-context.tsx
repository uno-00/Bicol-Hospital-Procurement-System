"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, ApiError } from "@/lib/api/client";
import type { SessionPayload } from "@/lib/auth/types";

type AuthContextValue = {
  session: SessionPayload | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  hasPermission: (code: string) => boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<SessionPayload>("/auth/me");
      setSession(data);
    } catch (error) {
      if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
        setSession(null);
        return;
      }
      setSession(null);
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<SessionPayload>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setSession(data);
  }, []);

  const logout = useCallback(async () => {
    await apiFetch<{ logged_out: boolean }>("/auth/logout", { method: "POST" });
    setSession(null);
  }, []);

  const hasPermission = useCallback(
    (code: string) => session?.permissions.includes(code) ?? false,
    [session],
  );

  const value = useMemo(
    () => ({ session, loading, login, logout, refresh, hasPermission }),
    [session, loading, login, logout, refresh, hasPermission],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
