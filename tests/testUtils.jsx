import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ThemeProvider from "../src/context/ThemeProvider";
import ToastProvider from "../src/context/ToastProvider";
import AuthProvider from "../src/context/AuthProvider";

export const MOCK_USER = {
  id: "u_test_1",
  email: "tester@gdocs.lite",
  name: "Test Writer",
};

export function createMockDoc(overrides = {}) {
  return {
    id: "doc_1",
    owner_id: MOCK_USER.id,
    title: "Project Architecture Notes",
    content: "<p>Hello world from Google Docs Lite</p>",
    is_starred: false,
    is_trashed: false,
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

export function renderWithRouter(ui, { initialEntries = ["/"] } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
  );
}

export function renderWithProviders(
  ui,
  { initialEntries = ["/"], includeAuth = true } = {}
) {
  const tree = includeAuth ? <AuthProvider>{ui}</AuthProvider> : ui;
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={initialEntries}>{tree}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
