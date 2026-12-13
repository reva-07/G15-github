import { useState, useCallback, useMemo, Suspense } from "react";
import { Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import CreateDocModal from "../components/CreateDocModal";
import PageLoader from "../components/PageLoader";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { api } from "../services/api";

const ROUTE_TITLES = {
  "/dashboard": "All Documents",
  "/my-documents": "My Documents",
  "/shared": "Shared with Me",
  "/trash": "Trash",
  "/settings": "Settings",
};

/**
 * Shared application shell layout for authenticated workspace routes.
 * Renders the persistent Sidebar, Navbar, Create Document modal, and nested route <Outlet />.
 */
export default function AppLayout() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createModalKey, setCreateModalKey] = useState(0);

  const filter = searchParams.get("filter");
  const pageTitle =
    location.pathname === "/dashboard" && filter === "starred"
      ? "Starred Documents"
      : ROUTE_TITLES[location.pathname] || "Google Docs Lite";

  const openCreateModal = useCallback(() => {
    setCreateModalKey((prev) => prev + 1);
    setIsCreateOpen(true);
  }, []);

  const closeCreateModal = useCallback(() => {
    if (!isCreating) {
      setIsCreateOpen(false);
    }
  }, [isCreating]);

  const handleCreateDocument = useCallback(
    async (templateData) => {
      if (isCreating) return;
      setIsCreating(true);
      try {
        const created = await api.documents.create({
          currentUser: user,
          title: templateData.title,
          content: templateData.content,
        });
        setIsCreateOpen(false);
        addToast(`Created "${created.title}"`, "success");
        navigate(`/documents/${created.id}`);
      } catch (err) {
        addToast(err?.message || "Failed to create document", "error");
      } finally {
        setIsCreating(false);
      }
    },
    [isCreating, user, addToast, navigate]
  );

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const outletContext = useMemo(
    () => ({
      openCreateModal,
    }),
    [openCreateModal]
  );

  return (
    <div className="app-shell">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
        onOpenCreateModal={openCreateModal}
      />

      <div className="app-main">
        <Navbar
          onToggleSidebar={toggleSidebar}
          title={pageTitle}
        />

        <main className="dash-body">
          <Suspense fallback={<PageLoader label="Loading view..." />}>
            <Outlet context={outletContext} />
          </Suspense>
        </main>
      </div>

      <CreateDocModal
        key={createModalKey}
        isOpen={isCreateOpen}
        onClose={closeCreateModal}
        onCreate={handleCreateDocument}
        isCreating={isCreating}
      />
    </div>
  );
}
