import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import Login from "../../src/pages/Login";
import Register from "../../src/pages/Register";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import { api } from "../../src/services/api";
import { renderWithProviders, MOCK_USER } from "../testUtils";

describe("Authentication & ProtectedRoute Integration", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders the login form with email, password, and demo helper", async () => {
    const getSessionSpy = jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: null });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      { initialEntries: ["/login"] }
    );

    await waitFor(() => {
      expect(getSessionSpy).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fill Demo" })).toBeInTheDocument();
  });

  it("displays validation errors when submitting an empty login form", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: null });
    const loginSpy = jest.spyOn(api.auth, "login");

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      { initialEntries: ["/login"] }
    );

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it("logs in through AuthProvider and redirects to dashboard", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: null });
    const loginSpy = jest.spyOn(api.auth, "login").mockResolvedValue({ user: MOCK_USER });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/dashboard"
          element={<h1>Dashboard Destination</h1>}
        />
      </Routes>,
      { initialEntries: ["/login"] }
    );

    await user.type(screen.getByLabelText(/Email address/i), "tester@gdocs.lite");
    await user.type(screen.getByLabelText(/Password/i), "password123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Dashboard Destination" })).toBeInTheDocument();
    });
    expect(loginSpy).toHaveBeenCalledWith({
      email: "tester@gdocs.lite",
      password: "password123",
    });
  });

  it("displays validation errors for invalid registration inputs", async () => {
    const user = userEvent.setup();
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: null });
    const registerSpy = jest.spyOn(api.auth, "register");

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<Register />} />
      </Routes>,
      { initialEntries: ["/register"] }
    );

    // Empty submission
    await user.click(screen.getByRole("button", { name: "Sign up" }));
    expect(screen.getByText("Full name is required.")).toBeInTheDocument();
    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(screen.getByText("Please confirm your password.")).toBeInTheDocument();

    // Invalid email, short password, mismatched confirm password
    await user.type(screen.getByLabelText(/Full name/i), "Bhumi");
    await user.type(screen.getByLabelText(/Email address/i), "bad-email");
    await user.type(screen.getByLabelText(/^Password/i), "123");
    await user.type(screen.getByLabelText(/Confirm password/i), "456");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 6 characters.")).toBeInTheDocument();
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users from protected routes to login", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: null });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<h1>Secret Workspace</h1>} />
        </Route>
      </Routes>,
      { initialEntries: ["/dashboard"] }
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    });
    expect(screen.queryByText("Secret Workspace")).not.toBeInTheDocument();
  });

  it("renders protected route when user session is authenticated", async () => {
    jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<h1>Secret Workspace</h1>} />
        </Route>
      </Routes>,
      { initialEntries: ["/dashboard"] }
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Secret Workspace" })).toBeInTheDocument();
    });
  });
});
