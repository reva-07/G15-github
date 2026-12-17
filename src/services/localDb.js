import { getItem, setItem } from "../utils/Storage.js";
import { normalizeEmail } from "../utils/authUtils.js";

export const STORAGE_KEY_DOCS = "gdocs_documents";
export const STORAGE_KEY_SHARES = "gdocs_shares";
export const STORAGE_KEY_VERSIONS = "gdocs_versions";

const SAMPLE_SHARED_DOC_ID = "doc-sample-shared-1";
const SAMPLE_COLLAB_OWNER_ID = "u_collab_eval";

const SAMPLE_SHARED_DOC = {
  id: SAMPLE_SHARED_DOC_ID,
  owner_id: SAMPLE_COLLAB_OWNER_ID,
  title: "Team Project Guidelines (Shared with You)",
  content:
    "<h1>Team Collaboration & Guidelines</h1><p>Welcome to Google Docs Lite! This document was shared with your demo account (<code>demo@gdocs.lite</code>) by your team coordinator.</p><h2>Project Scope</h2><ul><li>Review syllabus alignment for FEE-II evaluation.</li><li>Verify collaborator permissions and shared view filters.</li><li>Ensure live document updates persist cleanly.</li></ul><p>Feel free to open and review this document to test shared access!</p>",
  is_starred: false,
  is_trashed: false,
  created_at: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
  updated_at: new Date(Date.now() - 3600000 * 6).toISOString(),
};

const SAMPLE_SHARE_RECORD = {
  id: "sh_sample_demo_1",
  document_id: SAMPLE_SHARED_DOC_ID,
  shared_with_email: "demo@gdocs.lite",
  role: "editor",
  created_at: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
};

export function saveLocalDocs(docs) {
  setItem(STORAGE_KEY_DOCS, docs);
  setItem("documents", docs);
}

export function saveLocalDocsStrict(docs) {
  try {
    localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(docs));
    localStorage.setItem("documents", JSON.stringify(docs));
  } catch (error) {
    console.error("Failed to persist documents to localStorage:", error);
    throw new Error("Could not save changes to local browser storage.", { cause: error });
  }
}

export function getLocalDocs() {
  let existing = getItem(STORAGE_KEY_DOCS, null);
  if (!existing || !Array.isArray(existing) || existing.length === 0) {
    const legacy = getItem("documents", null);
    if (legacy && Array.isArray(legacy) && legacy.length > 0) {
      // Ensure legacy documents without an owner_id belong to the demo owner rather than leaking across users
      existing = legacy.map((doc) =>
        doc && !doc.owner_id ? { ...doc, owner_id: "u_demo_1" } : doc
      );
      saveLocalDocs(existing);
    }
  }

  if (existing && Array.isArray(existing) && existing.length > 0) {
    let modified = false;
    const normalizedDocs = existing.map((doc) => {
      if (doc && !doc.owner_id) {
        modified = true;
        return { ...doc, owner_id: "u_demo_1" };
      }
      return doc;
    });

    if (!normalizedDocs.some((d) => String(d.id) === SAMPLE_SHARED_DOC_ID)) {
      normalizedDocs.push(SAMPLE_SHARED_DOC);
      modified = true;
    }

    if (modified) {
      saveLocalDocs(normalizedDocs);
    }
    return normalizedDocs;
  }

  const initial = [
    {
      id: "doc-sample-1",
      owner_id: "u_demo_1",
      title: "DBMS Lecture Notes: Relational Model & SQL",
      content:
        "<h1>DBMS Lecture Notes</h1><p>A relational database organizes data into one or more tables (or 'relations') of columns and rows. Each row is known as a tuple.</p><h2>Key Concepts</h2><ul><li><strong>Primary Key:</strong> Uniquely identifies each record.</li><li><strong>Foreign Key:</strong> References a primary key in another table.</li><li><strong>ACID Properties:</strong> Atomicity, Consistency, Isolation, Durability.</li></ul>",
      is_starred: true,
      is_trashed: false,
      created_at: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      id: "doc-sample-2",
      owner_id: "u_demo_1",
      title: "Front End Engineering-II Project Plan",
      content:
        "<h1>Front End Engineering-II Evaluation</h1><p>Architecture breakdown of Google Docs Lite application.</p><h2>Topics Implemented</h2><ul><li>React Router v7 with protected navigation</li><li>Context API for Authentication and Theme</li><li>Zustand for Active Document Editor state</li><li>Supabase PostgreSQL API + Row-Level Security</li><li>Debounced search, filtering, and pagination</li></ul>",
      is_starred: true,
      is_trashed: false,
      created_at: new Date(Date.now() - 3600000 * 24 * 5).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 1).toISOString(),
    },
    {
      id: "doc-sample-3",
      owner_id: "u_demo_1",
      title: "Weekly Sprint Meeting Agenda",
      content:
        "<h2>Sprint Planning & Retro</h2><p>Date: October 2026</p><p>Objectives:</p><ol><li>Review outstanding PRs</li><li>Ship light/dark theme switch</li><li>Add safe auto-save retry queue</li></ol>",
      is_starred: false,
      is_trashed: false,
      created_at: new Date(Date.now() - 3600000 * 24 * 8).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 18).toISOString(),
    },
    {
      id: "doc-sample-4",
      owner_id: "u_demo_1",
      title: "Old Draft (Moved to Trash)",
      content: "<p>This is a deprecated draft stored in the trash.</p>",
      is_starred: false,
      is_trashed: true,
      created_at: new Date(Date.now() - 3600000 * 24 * 14).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 24 * 7).toISOString(),
    },
    SAMPLE_SHARED_DOC,
  ];

  saveLocalDocs(initial);
  return initial;
}

export function getLocalShares() {
  const existing = getItem(STORAGE_KEY_SHARES, null);
  if (!existing || !Array.isArray(existing) || existing.length === 0) {
    const initialShares = [SAMPLE_SHARE_RECORD];
    setItem(STORAGE_KEY_SHARES, initialShares);
    return initialShares;
  }

  if (
    !existing.some(
      (s) =>
        String(s.document_id) === SAMPLE_SHARED_DOC_ID &&
        normalizeEmail(s.shared_with_email) === "demo@gdocs.lite"
    )
  ) {
    const updated = [...existing, SAMPLE_SHARE_RECORD];
    setItem(STORAGE_KEY_SHARES, updated);
    return updated;
  }

  return existing;
}

export function getLocalVersions() {
  return getItem(STORAGE_KEY_VERSIONS, []);
}

export function isDocumentOwner(doc, currentUser) {
  if (!doc || !doc.owner_id || !currentUser?.id) return false;
  return String(doc.owner_id) === String(currentUser.id);
}

export function getUserShareRecord(doc, currentUser, shares) {
  if (!doc || !currentUser?.email) return null;
  const emailLower = normalizeEmail(currentUser.email);
  return (
    shares.find(
      (s) =>
        String(s.document_id) === String(doc.id) &&
        normalizeEmail(s.shared_with_email) === emailLower
    ) || null
  );
}

export function canReadLocalDocument(doc, currentUser, shares) {
  if (isDocumentOwner(doc, currentUser)) return true;
  return Boolean(getUserShareRecord(doc, currentUser, shares));
}

export function canEditLocalDocument(doc, currentUser, shares) {
  if (isDocumentOwner(doc, currentUser)) return true;
  const share = getUserShareRecord(doc, currentUser, shares);
  return share?.role === "editor";
}
