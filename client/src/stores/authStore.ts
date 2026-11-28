import { create } from "zustand";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (user: User, token: string) => void;
  updateUser: (data: Partial<User>) => void;
  logout: () => void;
  setLoading: (loading: boolean) => void;
}

// Read saved state on initial script load
const savedToken = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
const savedUserStr = typeof window !== "undefined" ? localStorage.getItem("auth_user") : null;
let initialUser: User | null = null;
try {
  if (savedUserStr) {
    initialUser = JSON.parse(savedUserStr);
  }
} catch {
  initialUser = null;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: initialUser,
  token: savedToken,
  isAuthenticated: Boolean(savedToken),
  isLoading: Boolean(savedToken && !initialUser),

  setAuth: (user: User, token: string) => {
    let persisted = true;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("auth_token", token);
        localStorage.setItem("auth_user", JSON.stringify(user));
      } catch (err) {
        persisted = false;
        console.error("Failed to persist auth data to localStorage", err);
        try {
          localStorage.removeItem("auth_token");
          localStorage.removeItem("auth_user");
        } catch {}
      }
    }
    if (!persisted) {
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      return;
    }
    set({ user, token, isAuthenticated: true, isLoading: false });
  },

  updateUser: (data) =>
    set((state) => {
      const updatedUser = state.user ? { ...state.user, ...data } : null;
      if (typeof window !== "undefined" && updatedUser) {
        try {
          localStorage.setItem("auth_user", JSON.stringify(updatedUser));
        } catch (err) {
          console.error("Failed to persist updated user to localStorage", err);
        }
      }
      return { user: updatedUser };
    }),

  logout: () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("auth_token");
        localStorage.removeItem("auth_user");
      } catch {}
    }
    set({ user: null, token: null, isAuthenticated: false, isLoading: false });
  },

  setLoading: (loading: boolean) => set({ isLoading: loading }),
}));
