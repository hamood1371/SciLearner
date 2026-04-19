import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { useGetMe, User } from "@workspace/api-client-react";
import { useLocation } from "wouter";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = "sciquest_token";

// Initialize token getter outside component lifecycle
setAuthTokenGetter(() => localStorage.getItem(TOKEN_KEY));

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [, setLocation] = useLocation();

  const { data: user, isLoading: isUserLoading, error: userError, refetch } = useGetMe({
    query: {
      enabled: !!token,
      retry: 1,
      staleTime: 5 * 60 * 1000,
    }
  });

  const login = useCallback((newToken: string) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    refetch();
  }, [refetch]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setLocation("/login");
  }, [setLocation]);

  // Only logout on explicit 401/403 auth errors — not transient network failures
  useEffect(() => {
    if (token && !isUserLoading && userError) {
      const status = (userError as any)?.status;
      if (status === 401 || status === 403) {
        logout();
      }
    }
  }, [token, isUserLoading, userError, logout]);

  const isAuthenticated = !!token && !!user;
  const isLoading = isUserLoading && !!token;

  return (
    <AuthContext.Provider value={{ user: user || null, token, isLoading, isAuthenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
