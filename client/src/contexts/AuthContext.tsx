import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AppRole } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";

export interface AuthUser {
  idUsuario: number;
  login: string;
  nome: string;
  cpf?: string;
  email?: string;
  matricula?: string;
  role: AppRole;
}

interface MeResponse {
  authenticated: boolean;
  user?: AuthUser;
  oracleEnabled: boolean;
}

interface AuthContextValue {
  loading: boolean;
  authenticated: boolean;
  oracleEnabled: boolean;
  user: AuthUser | null;
  hasRole: (...roles: AppRole[]) => boolean;
  refreshAuth: () => Promise<MeResponse | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [oracleEnabled, setOracleEnabled] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  const applyMe = useCallback((data: MeResponse) => {
    setAuthenticated(Boolean(data.authenticated && data.user));
    setUser(data.user ?? null);
    setOracleEnabled(Boolean(data.oracleEnabled));
  }, []);

  const refreshAuth = useCallback(async (): Promise<MeResponse | null> => {
    try {
      const res = await fetch(withBase("/api/auth/me"), {
        credentials: "same-origin",
      });
      if (!res.ok) {
        setAuthenticated(false);
        setUser(null);
        return null;
      }
      const data = (await res.json()) as MeResponse;
      applyMe(data);
      return data;
    } catch {
      setAuthenticated(false);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyMe]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const hasRole = useCallback(
    (...roles: AppRole[]): boolean => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  const logout = useCallback(async () => {
    try {
      await fetch(withBase("/api/auth/logout"), {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setAuthenticated(false);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        authenticated,
        oracleEnabled,
        user,
        hasRole,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de <AuthProvider>");
  }
  return ctx;
}
