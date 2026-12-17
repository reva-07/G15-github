import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import Login from "../../src/pages/Login";
import Register from "../../src/pages/Register";
import Dashboard from "../../src/pages/Dashboard";
import AppLayout from "../../src/layouts/AppLayout";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import { api } from "../../src/services/api";
import {
  STORAGE_KEY_USERS,
  STORAGE_KEY_AUTH,
  LEGACY_STORAGE_KEY_AUTH_SESSION,
  LEGACY_STORAGE_KEY_AUTH_USER,
} from "../../src/services/authService";
import { renderWithProviders } from "../testUtils";

function renderApp(initialEntries = ["/login"]) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
        </Route>
      </Route>
    </Routes>,
    { initialEntries }
  );
}

describe("Local Authentication, Session Persistence & User Isolation", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("registers a new user with hashed password, rejects duplicate email, and preserves session on reload", async () => {
    const user = userEvent.setup();

    const firstMount = renderApp(["/register"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Create account" })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full name/i), "Alice Walker");
    await user.type(screen.getByLabelText(/Email address/i), "  Alice@Example.COM ");
    await user.type(screen.getByLabelText(/^Password/i), "secret123");
    await user.type(screen.getByLabelText(/Confirm password/i), "secret123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "All Documents" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    });

    // Registered user's name appears in Navbar
    expect(screen.getByText("Alice Walker")).toBeInTheDocument();

    // Password must NOT be stored in plain text in localStorage
    const storedUsers = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS));
    const aliceRecord = storedUsers.find((u) => u.email === "alice@example.com");
    expect(aliceRecord).toBeDefined();
    expect(aliceRecord.id).toBeTruthy();
    expect(aliceRecord.name).toBe("Alice Walker");
    expect(aliceRecord.password).toBeUndefined();
    expect(aliceRecord.passwordHash).toBeTruthy();
    expect(aliceRecord.passwordSalt).toBeTruthy();

    // Session keys persisted
    const session = JSON.parse(localStorage.getItem(STORAGE_KEY_AUTH));
    expect(session).toEqual({
      id: aliceRecord.id,
      email: "alice@example.com",
      name: "Alice Walker",
    });

    // Simulate browser refresh by unmounting and remounting on /dashboard
    firstMount.unmount();
    renderApp(["/dashboard"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "All Documents" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    });
    expect(screen.getByText("Alice Walker")).toBeInTheDocument();

    // Duplicate registration with same email (case-insensitive) must fail
    const dupResult = await api.auth
      .register({
        email: "ALICE@example.com",
        password: "anotherPassword",
        name: "Alice Clone",
      })
      .catch((err) => err);
    expect(dupResult).toBeInstanceOf(Error);
    expect(dupResult.message).toBe("An account with this email already exists.");
  });

  it("blocks unregistered email and wrong password during login, and allows valid registered user login", async () => {
    const user = userEvent.setup();

    await api.auth.register({
      email: "bob@example.com",
      password: "bobPassword1",
      name: "Bob Builder",
    });
    await api.auth.logout();

    renderApp(["/login"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    });

    // 1. Unregistered email
    await user.type(screen.getByLabelText(/Email address/i), "nobody@example.com");
    await user.type(screen.getByLabelText(/Password/i), "anypassword");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(
        screen.getByText("No account found with this email. Please register first.")
      ).toBeInTheDocument();
    });
    expect(localStorage.getItem(STORAGE_KEY_AUTH)).toBeNull();

    // 2. Registered email with wrong password
    await user.clear(screen.getByLabelText(/Email address/i));
    await user.clear(screen.getByLabelText(/Password/i));
    await user.type(screen.getByLabelText(/Email address/i), "bob@example.com");
    await user.type(screen.getByLabelText(/Password/i), "wrongPassword");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(screen.getByText("Incorrect password. Please try again.")).toBeInTheDocument();
    });
    expect(localStorage.getItem(STORAGE_KEY_AUTH)).toBeNull();

    // 3. Correct credentials
    await user.clear(screen.getByLabelText(/Password/i));
    await user.type(screen.getByLabelText(/Password/i), "bobPassword1");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "All Documents" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    });
    expect(screen.getByText("Bob Builder")).toBeInTheDocument();
  });

  it("clears only session on logout while preserving registered accounts", async () => {
    await api.auth.register({
      email: "carol@example.com",
      password: "carolPassword",
      name: "Carol Danvers",
    });

    expect(localStorage.getItem(STORAGE_KEY_AUTH)).not.toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY_AUTH_SESSION)).not.toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY_AUTH_USER)).not.toBeNull();

    await api.auth.logout();

    expect(localStorage.getItem(STORAGE_KEY_AUTH)).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY_AUTH_SESSION)).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY_AUTH_USER)).toBeNull();

    // Registered account remains intact
    const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS));
    expect(users.some((u) => u.email === "carol@example.com")).toBe(true);

    // Can log back in after logout
    const loginRes = await api.auth.login({
      email: "carol@example.com",
      password: "carolPassword",
    });
    expect(loginRes.user.name).toBe("Carol Danvers");
  });

  it("isolates private documents between two registered users", async () => {
    const { user: userA } = await api.auth.register({
      email: "usera@example.com",
      password: "passwordA",
      name: "User A",
    });
    const docA = await api.documents.create({
      currentUser: userA,
      title: "User A Private Secret",
      content: "<p>Confidential A</p>",
    });

    await api.auth.logout();

    const { user: userB } = await api.auth.register({
      email: "userb@example.com",
      password: "passwordB",
      name: "User B",
    });

    const docsForB = await api.documents.list({ currentUser: userB, view: "all" });
    expect(docsForB.some((d) => d.id === docA.id)).toBe(false);

    await expect(api.documents.getById(docA.id, userB)).rejects.toThrow(
      /permission/i
    );
    await expect(
      api.documents.update(docA.id, { title: "Hacked" }, userB)
    ).rejects.toThrow(/permission/i);
  });
});
