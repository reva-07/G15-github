import { useState, useCallback, useRef } from "react";
import SearchBar from "../components/SearchBar";
import DocumentCard from "../components/DocumentCard";
import EmptyState from "../components/EmptyState";
import Pagination from "../components/Pagination";
import ConfirmModal from "../components/ConfirmModal";
import { useDocuments } from "../hooks/useDocuments";
import { useToast } from "../hooks/useToast";

export default function Trash() {
  const { addToast } = useToast();
  const {
    documents,
    allDocuments,
    totalItems,
    totalPages,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    loading,
    retrying,
    error,
    searchTerm,
    debouncedSearch,
    hasActiveSearch,
    setSearchTerm,
    toggleTrash,
    deletePermanently,
    refetch,
  } = useDocuments({ view: "trash" });

  const [permanentDeleteDoc, setPermanentDeleteDoc] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const restoringRef = useRef(false);

  const handleRestore = useCallback(
    async (id) => {
      if (restoringRef.current) return;
      restoringRef.current = true;
      try {
        await toggleTrash(id, false);
        addToast("Document restored to your library", "success");
      } catch (err) {
        addToast(err?.message || "Failed to restore document", "error");
      } finally {
        restoringRef.current = false;
      }
    },
    [toggleTrash, addToast]
  );

  const handleRequestPermanentDelete = useCallback(
    (docId) => {
      const target = documents.find((d) => d.id === docId);
      if (target) setPermanentDeleteDoc(target);
    },
    [documents]
  );

  async function handleConfirmPermanentDelete() {
    if (!permanentDeleteDoc || isProcessing) return;
    setIsProcessing(true);
    try {
      await deletePermanently(permanentDeleteDoc.id);
      addToast(`Permanently deleted "${permanentDeleteDoc.title}"`, "info");
      setPermanentDeleteDoc(null);
    } catch (err) {
      addToast(err?.message || "Failed to delete permanently", "error");
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <>
      <div className="dash-toolbar">
        <div>
          <h1 className="dash-page-heading">Trash</h1>
          <p className="dash-page-sub">
            Items in trash can be restored or deleted permanently.
          </p>
        </div>

        <div className="toolbar-actions">
          <SearchBar value={searchTerm} onChange={setSearchTerm} />
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>⚠ {error}</span>
          <button
            type="button"
            className="btn-ghost"
            onClick={refetch}
            disabled={loading || retrying}
          >
            {retrying ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      {loading ? (
        <div className="doc-grid-skeleton" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton-card" />
          ))}
        </div>
      ) : error ? null : allDocuments.length === 0 && !hasActiveSearch ? (
        <EmptyState
          title="Trash is empty"
          message="Documents you delete will show up here before permanent removal."
        />
      ) : documents.length === 0 ? (
        <EmptyState
          title="No matching trashed documents"
          message={`No trashed documents match "${debouncedSearch || searchTerm}".`}
          actionLabel="Clear Search"
          onAction={() => setSearchTerm("")}
        />
      ) : (
        <>
          <div className="doc-grid">
            {documents.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                isTrashView={true}
                onRestore={handleRestore}
                onDelete={handleRequestPermanentDelete}
              />
            ))}
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(permanentDeleteDoc)}
        onClose={() => setPermanentDeleteDoc(null)}
        onConfirm={handleConfirmPermanentDelete}
        title="Delete Permanently"
        message={`Are you sure you want to permanently delete "${permanentDeleteDoc?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Forever"
        confirmVariant="danger"
        isProcessing={isProcessing}
      />
    </>
  );
}
