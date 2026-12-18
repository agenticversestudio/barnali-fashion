"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { authApi, ApiError } from "@/lib/api";
import type { SessionUser, Role } from "@/types/api";

interface AuthContextType {
  user: SessionUser | null;
  role: Role | null;
  isAdmin: boolean;
  isStaff: boolean;
  loading: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  isAdmin: false,
  isStaff: false,
  loading: true,
  logout: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    // Only a real 401 means "not signed in". A timeout / 5xx / dropped connection must not throw a working user out:
    // retry a couple of times first, and keep the current user if the server is just unreachable.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await authApi.getMe();
        setUser(res.user);
        setLoading(false);
        return;
      } catch (e) {
        const unauthenticated = e instanceof ApiError && e.status === 401;
        if (!unauthenticated && attempt < 2) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        if (unauthenticated) {
          setUser(null);
          if (typeof window !== "undefined") {
            const path = window.location.pathname;
            if (path.startsWith("/crm") && path !== "/crm/login") router.push(`/crm/login?next=${encodeURIComponent(path)}`);
          }
        }
        // unreachable server: keep whatever user we already have (null on first load -> pages show their own load errors)
        break;
      }
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      router.push("/crm/login");
    }
  };

  const role = user?.role || null;
  const isAdmin = role === "admin";
  const isStaff = role === "staff";

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAdmin,
        isStaff,
        loading,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
