import { useState, useCallback } from "react";
import { api, setToken, setUser, clearToken, getUser } from "../lib/api";

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function useAuth() {
  const [user, setUserState] = useState<User | null>(getUser);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<{ token: string; user: User }>("/api/auth/login", { email, password });
      setToken(res.token);
      setUser(res.user);
      setUserState(res.user);
      return res.user;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Login failed";
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const signup = useCallback(async (email: string, password: string, name: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<{ token: string; user: User }>("/api/auth/signup", { email, password, name });
      setToken(res.token);
      setUser(res.user);
      setUserState(res.user);
      return res.user;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Signup failed";
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUserState(null);
  }, []);

  return { user, loading, error, login, signup, logout };
}
