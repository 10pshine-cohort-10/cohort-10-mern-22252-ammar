import { TextDecoder, TextEncoder } from "util";
Object.assign(global, { TextEncoder, TextDecoder });

import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import * as ReactRouterDom from "react-router-dom";
import { NotesPage } from "../pages/NotesPage";
import { notesService } from "@/services/notes/notesService";

let mockRouterOverride: {
  useLocation: () => ReturnType<typeof ReactRouterDom.useLocation>;
  useNavigate: () => ReturnType<typeof ReactRouterDom.useNavigate>;
} | null = null;

jest.mock("react-router-dom", () => {
  const actual = jest.requireActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useLocation: () => (mockRouterOverride ? mockRouterOverride.useLocation() : actual.useLocation()),
    useNavigate: () => (mockRouterOverride ? mockRouterOverride.useNavigate() : actual.useNavigate()),
  };
});

jest.mock("@/services/notes/notesService", () => ({
  notesService: {
    getNotes: jest.fn(),
    updateNote: jest.fn(),
    deleteNote: jest.fn(),
  },
}));

jest.mock("@/stores/authStore", () => ({
  useAuthStore: () => ({
    user: { name: "Test User", email: "test@example.com" },
    logout: jest.fn(),
  }),
}));

const mockedGetNotes = notesService.getNotes as jest.MockedFunction<typeof notesService.getNotes>;

describe("NotesPage search preservation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouterOverride = null;
    mockedGetNotes.mockResolvedValue({
      success: true,
      statusCode: 200,
      message: "ok",
      data: {
        notes: [
          {
            _id: "note-1",
            title: "Alpha Note",
            content: "<p>Body</p>",
            category: "Work",
            tags: [],
            isPinned: false,
            isArchived: false,
            userId: "user-1",
            createdAt: "2026-12-20T00:00:00.000Z",
            updatedAt: "2026-12-20T00:00:00.000Z",
            __v: 0,
          },
        ],
        stats: { total: 1, pinned: 0, archived: 0 },
      },
    });
  });

  afterEach(() => {
    mockRouterOverride = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("preserves initialSearch from dashboard when switching to Pinned or Archived filters and across browser Back", async () => {
    const EditorWithBack: React.FC = () => {
      const nav = ReactRouterDom.useNavigate();
      return (
        <div>
          <span>Editor</span>
          <button type="button" onClick={() => nav(-1)}>
            Back
          </button>
        </div>
      );
    };

    render(
      <ReactRouterDom.MemoryRouter
        initialEntries={[{ pathname: "/notes", state: { initialSearch: "Alpha" } }]}
      >
        <ReactRouterDom.Routes>
          <ReactRouterDom.Route path="/notes" element={<NotesPage />} />
          <ReactRouterDom.Route path="/editor/:id" element={<EditorWithBack />} />
        </ReactRouterDom.Routes>
      </ReactRouterDom.MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText("Search your notes...") as HTMLInputElement;
    expect(searchInput.value).toBe("Alpha");

    await waitFor(() => {
      expect(mockedGetNotes).toHaveBeenCalledWith({
        isPinned: undefined,
        isArchived: false,
        search: "Alpha",
      });
    });

    fireEvent.click(screen.getByRole("link", { name: /pinned/i }));

    expect((screen.getByPlaceholderText("Search your notes...") as HTMLInputElement).value).toBe(
      "Alpha"
    );
    await waitFor(() => {
      expect(mockedGetNotes).toHaveBeenLastCalledWith({
        isPinned: true,
        isArchived: false,
        search: "Alpha",
      });
    });

    fireEvent.click(screen.getByRole("link", { name: /archived/i }));

    expect((screen.getByPlaceholderText("Search your notes...") as HTMLInputElement).value).toBe(
      "Alpha"
    );
    await waitFor(() => {
      expect(mockedGetNotes).toHaveBeenLastCalledWith({
        isPinned: undefined,
        isArchived: true,
        search: "Alpha",
      });
    });

    // Navigate to a result and return via browser Back (-1)
    fireEvent.click(await screen.findByRole("link", { name: "Alpha Note" }));
    expect(screen.getByText("Editor")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect((await screen.findByPlaceholderText("Search your notes...") as HTMLInputElement).value).toBe(
      "Alpha"
    );
    await waitFor(() => {
      expect(mockedGetNotes).toHaveBeenLastCalledWith({
        isPinned: undefined,
        isArchived: true,
        search: "Alpha",
      });
    });
  });

  it("keeps keystrokes typed between debounce timer firing and deferred route-state commit", async () => {
    jest.useFakeTimers();

    let pendingCommit: (() => void) | null = null;
    const DeferredLocationHost: React.FC = () => {
      const [loc, setLoc] = React.useState<{
        pathname: string;
        search: string;
        state: unknown;
        key: string;
      }>({
        pathname: "/notes",
        search: "",
        state: null,
        key: "init",
      });

      const fakeNavigate = React.useCallback(
        (to: string, options?: { replace?: boolean; state?: unknown }) => {
          pendingCommit = () => {
            const [pathname, rawSearch = ""] = to.split("?");
            setLoc({
              pathname,
              search: rawSearch ? `?${rawSearch}` : "",
              state: options?.state ?? null,
              key: `key-${Math.random()}`,
            });
          };
        },
        []
      );

      mockRouterOverride = {
        useLocation: () => ({ ...loc, hash: "" }),
        useNavigate: () => fakeNavigate as ReturnType<typeof ReactRouterDom.useNavigate>,
      };

      return <NotesPage />;
    };

    render(
      <ReactRouterDom.MemoryRouter initialEntries={["/notes"]}>
        <DeferredLocationHost />
      </ReactRouterDom.MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText("Search your notes...") as HTMLInputElement;

    fireEvent.change(searchInput, { target: { value: "Alpha" } });

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    expect(pendingCommit).not.toBeNull();

    // Keystroke injected after debounce timer fired but before deferred navigate committed
    fireEvent.change(searchInput, { target: { value: "Alphab" } });
    expect(searchInput.value).toBe("Alphab");

    // Now the deferred route-state update ("Alpha") commits
    await act(async () => {
      pendingCommit?.();
    });

    expect(searchInput.value).toBe("Alphab");

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    expect(mockedGetNotes).toHaveBeenLastCalledWith({
      isPinned: undefined,
      isArchived: false,
      search: "Alphab",
    });
  });
});
