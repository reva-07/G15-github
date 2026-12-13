import { screen, waitFor, fireEvent, act, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import Editor from "../../src/pages/Editor";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import { useDocumentStore } from "../../src/store/documentStore";
import { api } from "../../src/services/api";
import { renderWithProviders, MOCK_USER, createMockDoc } from "../testUtils";

function renderEditor(docId = "doc_1") {
  return renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/documents/:id" element={<Editor />} />
        <Route path="/dashboard" element={<h1>Dashboard Home</h1>} />
      </Route>
    </Routes>,
    { initialEntries: [`/documents/${docId}`] }
  );
}

describe("Editor, Zustand Store, and Auto-Save Integration", () => {
  beforeEach(() => {
    useDocumentStore.getState().resetStore();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    jest.restoreAllMocks();
    useDocumentStore.getState().resetStore();
  });

  it("loads the requested document and syncs Zustand word/character counts", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "getById").mockResolvedValue(
      createMockDoc({
        id: "doc_101",
        title: "Evaluation Notes",
        content: "<p>React testing works</p>",
      })
    );

    renderEditor("doc_101");

    await waitFor(() => {
      expect(screen.getByLabelText("Document title")).toHaveValue("Evaluation Notes");
    });

    const paper = screen.getByRole("textbox", { name: "Document content" });
    expect(paper.innerHTML).toBe("<p>React testing works</p>");
    expect(screen.getByText(/3 words · 19 characters/i)).toBeInTheDocument();
    expect(screen.getByText("Saved")).toBeInTheDocument();
  });

  it("updates document content and persists changes via debounced auto-save", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "getById").mockResolvedValue(
      createMockDoc({
        id: "doc_202",
        title: "Draft Title",
        content: "<p>Initial text</p>",
      })
    );
    const updateSpy = jest.spyOn(api.documents, "update").mockResolvedValue(
      createMockDoc({
        id: "doc_202",
        title: "Draft Title Updated",
        content: "<p>Updated document body text</p>",
      })
    );

    renderEditor("doc_202");

    await waitFor(() => {
      expect(screen.getByLabelText("Document title")).toHaveValue("Draft Title");
    });

    const titleInput = screen.getByLabelText("Document title");
    await user.type(titleInput, " Updated");

    const paper = screen.getByRole("textbox", { name: "Document content" });
    paper.innerHTML = "<p>Updated document body text</p>";
    fireEvent.input(paper);

    expect(screen.getByText("Saving...")).toBeInTheDocument();
    expect(screen.getByText(/4 words · 26 characters/i)).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "doc_202",
        {
          title: "Draft Title Updated",
          content: "<p>Updated document body text</p>",
        },
        MOCK_USER
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
  });

  it("displays Document Unavailable error and retries loading when Retry is clicked", async () => {
    const user = userEvent.setup();
    const consoleErrSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });

    const getByIdSpy = jest
      .spyOn(api.documents, "getById")
      .mockRejectedValueOnce(new Error("The requested document could not be found."))
      .mockResolvedValueOnce(
        createMockDoc({ id: "doc_303", title: "Recovered Editor Doc", content: "<p>Back online</p>" })
      );

    renderEditor("doc_303");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Document Unavailable" })).toBeInTheDocument();
    });
    expect(screen.getByText("The requested document could not be found.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Document title")).toHaveValue("Recovered Editor Doc");
    });
    expect(getByIdSpy).toHaveBeenCalledTimes(2);
    consoleErrSpy.mockRestore();
  });

  it("shows Save failed and retries persistence when auto-save fails", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const consoleErrSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
    jest.spyOn(api.documents, "getById").mockResolvedValue(
      createMockDoc({ id: "doc_404", title: "Save Retry Doc", content: "<p>Old</p>" })
    );
    const updateSpy = jest
      .spyOn(api.documents, "update")
      .mockRejectedValueOnce(new Error("Network failure"))
      .mockResolvedValueOnce(
        createMockDoc({ id: "doc_404", title: "Save Retry Doc", content: "<p>Edited content</p>" })
      );

    renderEditor("doc_404");

    await waitFor(() => {
      expect(screen.getByLabelText("Document title")).toHaveValue("Save Retry Doc");
    });

    const paper = screen.getByRole("textbox", { name: "Document content" });
    paper.innerHTML = "<p>Edited content</p>";
    fireEvent.input(paper);

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });

    await waitFor(() => {
      expect(screen.getByText(/Save failed/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
    expect(updateSpy).toHaveBeenCalledTimes(2);
    consoleErrSpy.mockRestore();
  });
});
