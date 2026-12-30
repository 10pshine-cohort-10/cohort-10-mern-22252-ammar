import { useAuthStore } from "../stores/authStore";
import type { User } from "../types";

describe("authStore Zustand state", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  const mockUser: User = {
    id: "user-123",
    name: "Test User",
    email: "test@example.com",
    role: "Standard User",
    status: "Active",
  };

  it("should initialize with unauthenticated state", () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it("should set user and token upon setAuth", () => {
    useAuthStore.getState().setAuth(mockUser, "sample-jwt-token");

    const state = useAuthStore.getState();
    expect(state.user).toEqual(mockUser);
    expect(state.token).toBe("sample-jwt-token");
    expect(state.isAuthenticated).toBe(true);
    expect(localStorage.getItem("auth_token")).toBe("sample-jwt-token");
  });

  it("should update user details upon updateUser", () => {
    useAuthStore.getState().setAuth(mockUser, "sample-jwt-token");
    useAuthStore.getState().updateUser({ name: "Updated Name" });

    const state = useAuthStore.getState();
    expect(state.user?.name).toBe("Updated Name");
    expect(state.user?.email).toBe("test@example.com");
  });

  it("should clear state and remove storage upon logout", () => {
    useAuthStore.getState().setAuth(mockUser, "sample-jwt-token");
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(localStorage.getItem("auth_token")).toBeNull();
  });
});
