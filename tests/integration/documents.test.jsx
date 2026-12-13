import { screen, waitFor, act, within, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import AppLayout from "../../src/layouts/AppLayout";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import Dashboard from "../../src/pages/Dashboard";
import Trash from "../../src/pages/Trash";
import { useDocuments } from "../../src/hooks/useDocuments";
import AuthProvider from "../../src/context/AuthProvider";
import { api } from "../../src/services/api";
import { renderWithProviders, MOCK_USER, createMockDoc } from "../testUtils";

function renderWorkspace(initialEntries = ["/dashboard"]) {
  return renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/trash" element={<Trash />} />
        </Route>
        <Route path="/documents/:id" element={<h1>Editor Route Opened</h1>} />
      </Route>
    </Routes>,
    { initialEntries }
  );
}

describe("Document Management, Search, Trash, and Error/Retry Integration", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("fetches and displays documents on the Dashboard", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([
      createMockDoc({ id: "d1", title: "Alpha Spec" }),
      createMockDoc({ id: "d2", title: "Beta Notes" }),
    ]);

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Alpha Spec" })).toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Beta Notes" })).toBeInTheDocument();
    expect(screen.getByText("2 documents available")).toBeInTheDocument();
  });

  it("displays empty state when no documents exist", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([]);

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "+ Create your first document" })).toBeInTheDocument();
  });

  it("filters documents via debounced search and handles empty search results", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    const allDocs = [
      createMockDoc({ id: "d1", title: "React Architecture" }),
      createMockDoc({ id: "d2", title: "Database Design" }),
    ];

    const listSpy = jest.spyOn(api.documents, "list").mockImplementation(async ({ search }) => {
      if (!search) return allDocs;
      return allDocs.filter((d) => d.title.toLowerCase().includes(search.toLowerCase()));
    });

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "React Architecture" })).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search documents" });
    await user.type(searchInput, "Database");

    act(() => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ search: "Database" })
      );
    });
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "React Architecture" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Database Design" })).toBeInTheDocument();

    // Non-matching search shows "No matching documents" and Clear Search
    await user.clear(searchInput);
    await user.type(searchInput, "NonexistentQuery");
    act(() => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No matching documents" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Clear Search" }));
    act(() => {
      jest.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "React Architecture" })).toBeInTheDocument();
    });
  });

  it("creates a new document via CreateDocModal and navigates to the editor", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([]);
    const createSpy = jest.spyOn(api.documents, "create").mockResolvedValue(
      createMockDoc({ id: "doc_new_1", title: "Sprint Plan" })
    );

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    });

    const sidebar = screen.getByLabelText("Main Navigation");
    await user.click(within(sidebar).getByRole("button", { name: /\+ New Document/i }));
    const titleInput = screen.getByLabelText(/Document Title/i);
    await user.type(titleInput, "Sprint Plan");
    await user.click(screen.getByRole("button", { name: "Create & Open Editor" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Editor Route Opened" })).toBeInTheDocument();
    });
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        currentUser: MOCK_USER,
        title: "Sprint Plan",
      })
    );
  });

  it("updates the document list immediately when createDocument is called via useDocuments", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([
      createMockDoc({ id: "d1", title: "Existing Doc" }),
    ]);
    jest.spyOn(api.documents, "create").mockResolvedValue(
      createMockDoc({ id: "d2", title: "Newly Created Doc" })
    );

    const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;
    const { result } = renderHook(() => useDocuments({ view: "all" }), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.allDocuments).toHaveLength(1);

    await act(async () => {
      await result.current.createDocument({ title: "Newly Created Doc" });
    });

    expect(result.current.allDocuments).toHaveLength(2);
    expect(result.current.allDocuments[0].title).toBe("Newly Created Doc");
  });

  it("moves a document to Trash after confirmation and removes it from Dashboard", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([
      createMockDoc({ id: "d1", title: "Draft Proposal" }),
    ]);
    const trashSpy = jest.spyOn(api.documents, "toggleTrash").mockResolvedValue(
      createMockDoc({ id: "d1", title: "Draft Proposal", is_trashed: true })
    );

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Draft Proposal" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Move Draft Proposal to trash" }));
    expect(screen.getByRole("dialog", { name: "Move to Trash" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Move to Trash" }));

    await waitFor(() => {
      expect(trashSpy).toHaveBeenCalledWith("d1", true, MOCK_USER);
    });
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Draft Proposal" })).not.toBeInTheDocument();
    });
  });

  it("restores a trashed document from the Trash page", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "list").mockResolvedValue([
      createMockDoc({ id: "d_trash_1", title: "Archived Note", is_trashed: true }),
    ]);
    const restoreSpy = jest.spyOn(api.documents, "toggleTrash").mockResolvedValue(
      createMockDoc({ id: "d_trash_1", title: "Archived Note", is_trashed: false })
    );

    renderWorkspace(["/trash"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Archived Note" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Restore Archived Note" }));

    await waitFor(() => {
      expect(restoreSpy).toHaveBeenCalledWith("d_trash_1", false, MOCK_USER);
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Trash is empty" })).toBeInTheDocument();
    });
  });

  it("displays an error banner on API failure and retries the failed request", async () => {
    const user = userEvent.setup();
    const consoleErrSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });

    const listSpy = jest
      .spyOn(api.documents, "list")
      .mockRejectedValueOnce(new Error("Network connection failed. Please check your internet connection and try again."))
      .mockResolvedValueOnce([createMockDoc({ id: "d_rec", title: "Recovered Doc" })]);

    renderWorkspace(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Network connection failed. Please check your internet connection and try again."
      );
    });
    expect(screen.queryByRole("heading", { name: "No documents yet" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Recovered Doc" })).toBeInTheDocument();
    });
    expect(listSpy).toHaveBeenCalledTimes(2);
    consoleErrSpy.mockRestore();
  });
});
