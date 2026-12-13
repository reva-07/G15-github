import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AuthProvider from "./context/AuthProvider";
import ThemeProvider from "./context/ThemeProvider";
import ToastProvider from "./context/ToastProvider";
import ProtectedRoute from "./components/ProtectedRoute";
import PageLoader from "./components/PageLoader";
import AppLayout from "./layouts/AppLayout";

// Eagerly loaded auth entry pages
import Login from "./pages/Login";
import Register from "./pages/Register";

// Lazy-loaded application & secondary pages (route-based code splitting)
const Dashboard = lazy(() => import("./pages/Dashboard"));
const MyDocuments = lazy(() => import("./pages/MyDocuments"));
const SharedWithMe = lazy(() => import("./pages/SharedWithMe"));
const Trash = lazy(() => import("./pages/Trash"));
const Settings = lazy(() => import("./pages/Settings"));
const Editor = lazy(() => import("./pages/Editor"));
const NotFound = lazy(() => import("./pages/NotFound"));

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Default redirect to dashboard */}
                <Route path="/" element={<Navigate to="/dashboard" replace />} />

                {/* Public Authentication Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Protected Application Routes */}
                <Route element={<ProtectedRoute />}>
                  {/* Shared Workspace Layout (Sidebar + Navbar + Outlet) */}
                  <Route element={<AppLayout />}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/my-documents" element={<MyDocuments />} />
                    <Route path="/shared" element={<SharedWithMe />} />
                    <Route path="/trash" element={<Trash />} />
                    <Route path="/settings" element={<Settings />} />
                  </Route>

                  {/* Document Editor Routes (supporting both /documents/:id and /document/:id) */}
                  <Route path="/documents/:id" element={<Editor />} />
                  <Route path="/document/:id" element={<Editor />} />
                </Route>

                {/* 404 Not Found Catch-All */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
