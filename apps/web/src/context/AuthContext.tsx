import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  AuthResponse,
  AuthUser,
  BusinessSummary,
  LoginInput,
  RegisterInput,
} from "@alyph/shared";
import {
  api,
  setActiveBusinessId as setApiBusinessId,
} from "../lib/api";

const BUSINESS_KEY = "alyph.activeBusinessId";

interface AuthContextValue {
  user: AuthUser | null;
  businesses: BusinessSummary[];
  activeBusiness: BusinessSummary | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  switchBusiness: (id: string) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [storedBusinessId, setStoredBusinessId] = useState<string | null>(
    () => window.localStorage.getItem(BUSINESS_KEY),
  );
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;

    api
      .get<AuthResponse>("/auth/me")
      .then((data) => {
        if (!cancelled) setAuth(data);
      })
      .catch(() => {
        if (!cancelled) setAuth(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeBusiness = useMemo(() => {
    if (!auth) return null;

    return (
      auth.businesses.find((business) => business.id === storedBusinessId) ??
      auth.businesses[0] ??
      null
    );
  }, [auth, storedBusinessId]);

  useEffect(() => {
    const id = activeBusiness?.id ?? null;
    setApiBusinessId(id);

    if (id) {
      window.localStorage.setItem(BUSINESS_KEY, id);
    } else {
      window.localStorage.removeItem(BUSINESS_KEY);
    }
  }, [activeBusiness?.id]);

  const applyAuth = useCallback((data: AuthResponse) => {
    setAuth(data);

    const stored = window.localStorage.getItem(BUSINESS_KEY);
    const nextId =
      data.businesses.find((business) => business.id === stored)?.id ??
      data.businesses[0]?.id ??
      null;

    setStoredBusinessId(nextId);
    setApiBusinessId(nextId);

    if (nextId) {
      window.localStorage.setItem(BUSINESS_KEY, nextId);
    } else {
      window.localStorage.removeItem(BUSINESS_KEY);
    }
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const data = await api.post<AuthResponse>("/auth/login", input);
      applyAuth(data);
      queryClient.clear();
    },
    [applyAuth, queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const data = await api.post<AuthResponse>("/auth/register", input);
      applyAuth(data);
      queryClient.clear();
    },
    [applyAuth, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setAuth(null);
      setStoredBusinessId(null);
      setApiBusinessId(null);
      window.localStorage.removeItem(BUSINESS_KEY);
      queryClient.clear();
    }
  }, [queryClient]);

  const switchBusiness = useCallback(
    (id: string) => {
      setStoredBusinessId(id);
      setApiBusinessId(id);
      window.localStorage.setItem(BUSINESS_KEY, id);
      queryClient.clear();
    },
    [queryClient],
  );

  const refresh = useCallback(async () => {
    const data = await api.get<AuthResponse>("/auth/me");
    applyAuth(data);
  }, [applyAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: auth?.user ?? null,
      businesses: auth?.businesses ?? [],
      activeBusiness,
      loading,
      login,
      register,
      logout,
      switchBusiness,
      refresh,
    }),
    [
      auth,
      activeBusiness,
      loading,
      login,
      register,
      logout,
      switchBusiness,
      refresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }

  return context;
}
