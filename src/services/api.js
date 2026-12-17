import { supabase, isConfigured } from "./supabase.js";
import { setItem } from "../utils/Storage.js";
import { normalizeApiError } from "../utils/apiError.js";
import { normalizeEmail } from "../utils/authUtils.js";
import { authService } from "./authService.js";
import {
  STORAGE_KEY_SHARES,
  STORAGE_KEY_VERSIONS,
  getLocalDocs,
  saveLocalDocsStrict,
  getLocalShares,
  getLocalVersions,
  isDocumentOwner,
  getUserShareRecord,
  canReadLocalDocument,
  canEditLocalDocument,
} from "./localDb.js";

const ALLOWED_SORT_FIELDS = new Set(["updated_at", "created_at", "title"]);
const ALLOWED_DOC_UPDATE_FIELDS = new Set(["title", "content", "is_starred", "is_trashed"]);

const delay = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

export const api = {
  getMode() {
    return {
      isCloud: isConfigured,
      mode: isConfigured ? "supabase" : "local_database",
      status: isConfigured
        ? "Connected to Supabase PostgreSQL Cloud"
        : "Local Database Mode (localStorage fallback)",
    };
  },

  // ----------------------------------------------------------------------------
  // AUTHENTICATION APIs
  // ----------------------------------------------------------------------------
  auth: authService,

  // ----------------------------------------------------------------------------
  // DOCUMENTS CRUD APIs
  // ----------------------------------------------------------------------------
  documents: {
    async list({ currentUser, view = "all", search = "", sortBy = "updated_at", sortOrder = "desc" }) {
      const safeSortBy = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : "updated_at";
      const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

      if (isConfigured) {
        if (!currentUser?.id) {
          throw normalizeApiError({ status: 401, message: "Unauthorized" });
        }
        try {
          let query = supabase
            .from("documents")
            .select("id, owner_id, title, content, is_starred, is_trashed, created_at, updated_at");

          if (view === "trash") {
            query = query.eq("is_trashed", true);
          } else {
            query = query.eq("is_trashed", false);
            if (view === "starred") {
              query = query.eq("is_starred", true);
            } else if (view === "owned") {
              query = query.eq("owner_id", currentUser.id);
            } else if (view === "shared") {
              query = query.neq("owner_id", currentUser.id);
            }
          }

          if (search.trim()) {
            query = query.ilike("title", `%${search.trim()}%`);
          }

          query = query.order(safeSortBy, { ascending: safeSortOrder === "asc" });

          const { data, error } = await query;
          if (error) throw error;
          return data || [];
        } catch (err) {
          throw normalizeApiError(err, "Could not load documents from server.");
        }
      }

      await delay(30);
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      const docs = getLocalDocs();
      const shares = getLocalShares();

      const userAccessible = docs.filter((doc) => canReadLocalDocument(doc, currentUser, shares));

      let filtered = userAccessible.filter((doc) => {
        if (view === "trash") return Boolean(doc.is_trashed);
        if (doc.is_trashed) return false;
        if (view === "starred") return Boolean(doc.is_starred);
        if (view === "owned") return isDocumentOwner(doc, currentUser);
        if (view === "shared") {
          return (
            doc.owner_id &&
            String(doc.owner_id) !== String(currentUser.id) &&
            Boolean(getUserShareRecord(doc, currentUser, shares))
          );
        }
        return true;
      });

      if (search.trim()) {
        const query = search.trim().toLowerCase();
        filtered = filtered.filter(
          (d) =>
            (d.title && d.title.toLowerCase().includes(query)) ||
            (d.content && d.content.toLowerCase().includes(query))
        );
      }

      filtered.sort((a, b) => {
        const valA = a[safeSortBy] || a.updatedAt || "";
        const valB = b[safeSortBy] || b.updatedAt || "";
        if (safeSortBy === "title") {
          return safeSortOrder === "asc"
            ? String(valA).localeCompare(String(valB))
            : String(valB).localeCompare(String(valA));
        }
        return safeSortOrder === "asc"
          ? new Date(valA) - new Date(valB)
          : new Date(valB) - new Date(valA);
      });

      return filtered;
    },

    async getById(id, currentUser) {
      if (!id) throw new Error("Document ID is required.");
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("documents")
            .select("*")
            .eq("id", id)
            .single();
          if (error) throw error;
          return data;
        } catch (err) {
          throw normalizeApiError(err, "Could not open this document.");
        }
      }

      await delay(20);
      const docs = getLocalDocs();
      const shares = getLocalShares();
      const doc = docs.find((d) => String(d.id) === String(id));
      if (!doc) throw new Error("The requested document could not be found.");
      if (!canReadLocalDocument(doc, currentUser, shares)) {
        throw new Error("You do not have permission to view this document.");
      }

      return doc;
    },

    async create({ currentUser, title = "Untitled document", content = "<p>Start writing...</p>" }) {
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      const now = new Date().toISOString();
      const newDoc = {
        title: String(title || "Untitled document").trim() || "Untitled document",
        content,
        owner_id: currentUser.id,
        is_starred: false,
        is_trashed: false,
        created_at: now,
        updated_at: now,
      };

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("documents")
            .insert([newDoc])
            .select()
            .single();
          if (error) throw error;
          return data;
        } catch (err) {
          throw normalizeApiError(err, "Failed to create document.");
        }
      }

      await delay(30);
      const docs = getLocalDocs();
      const created = {
        ...newDoc,
        id: "doc_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      };
      docs.unshift(created);
      saveLocalDocsStrict(docs);
      return created;
    },

    async update(id, updates, currentUser) {
      if (!id) throw new Error("Document ID is required.");
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      const sanitizedUpdates = {};
      for (const [key, value] of Object.entries(updates || {})) {
        if (ALLOWED_DOC_UPDATE_FIELDS.has(key)) {
          sanitizedUpdates[key] = value;
        }
      }

      const updatePayload = {
        ...sanitizedUpdates,
        updated_at: new Date().toISOString(),
      };

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("documents")
            .update(updatePayload)
            .eq("id", id)
            .select()
            .single();
          if (error) throw error;
          return data;
        } catch (err) {
          throw normalizeApiError(err, "Failed to save document changes.");
        }
      }

      await delay(30);
      const docs = getLocalDocs();
      const shares = getLocalShares();
      const index = docs.findIndex((d) => String(d.id) === String(id));
      if (index === -1) throw new Error("The requested document could not be found.");

      if (!canEditLocalDocument(docs[index], currentUser, shares)) {
        throw new Error("You do not have permission to edit this document.");
      }

      docs[index] = { ...docs[index], ...updatePayload };
      saveLocalDocsStrict(docs);
      return docs[index];
    },

    async duplicate(id, currentUser) {
      const original = await this.getById(id, currentUser);
      return this.create({
        currentUser,
        title: `Copy of ${original.title}`,
        content: original.content,
      });
    },

    async toggleTrash(id, is_trashed, currentUser) {
      return this.update(id, { is_trashed: Boolean(is_trashed) }, currentUser);
    },

    async toggleStar(id, is_starred, currentUser) {
      return this.update(id, { is_starred: Boolean(is_starred) }, currentUser);
    },

    async deletePermanently(id, currentUser) {
      if (!id) throw new Error("Document ID is required.");
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("documents")
            .delete()
            .eq("id", id)
            .eq("owner_id", currentUser.id)
            .select("id");
          if (error) throw error;
          if (!data || data.length === 0) {
            throw new Error("Document not found or only the owner can delete it permanently.");
          }
          return true;
        } catch (err) {
          throw normalizeApiError(err, "Failed to permanently delete document.");
        }
      }

      await delay(30);
      const docs = getLocalDocs();
      const target = docs.find((d) => String(d.id) === String(id));
      if (!target) throw new Error("The requested document could not be found.");
      if (!isDocumentOwner(target, currentUser)) {
        throw new Error("Only the document owner can permanently delete this document.");
      }

      const filtered = docs.filter((d) => String(d.id) !== String(id));
      saveLocalDocsStrict(filtered);
      return true;
    },
  },

  // ----------------------------------------------------------------------------
  // SHARING & COLLABORATION PERMISSIONS
  // ----------------------------------------------------------------------------
  shares: {
    async list(documentId, currentUser) {
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("document_shares")
            .select("*")
            .eq("document_id", documentId);
          if (error) throw error;
          return data || [];
        } catch (err) {
          throw normalizeApiError(err, "Could not load collaborators.");
        }
      }

      await delay(20);
      const docs = getLocalDocs();
      const shares = getLocalShares();
      const doc = docs.find((d) => String(d.id) === String(documentId));
      if (!doc || !canReadLocalDocument(doc, currentUser, shares)) {
        throw new Error("You do not have permission to view collaborators for this document.");
      }
      return shares.filter((s) => String(s.document_id) === String(documentId));
    },

    async add(documentId, email, role = "viewer", currentUser) {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail) throw new Error("Collaborator email is required.");
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("document_shares")
            .upsert(
              [{ document_id: documentId, shared_with_email: normalizedEmail, role }],
              { onConflict: "document_id,shared_with_email" }
            )
            .select()
            .single();
          if (error) throw error;
          return data;
        } catch (err) {
          throw normalizeApiError(err, "Failed to share document.");
        }
      }

      await delay(30);
      const docs = getLocalDocs();
      const doc = docs.find((d) => String(d.id) === String(documentId));
      if (!doc || !isDocumentOwner(doc, currentUser)) {
        throw new Error("Only the document owner can manage sharing permissions.");
      }

      const shares = getLocalShares();
      const existing = shares.find(
        (s) =>
          String(s.document_id) === String(documentId) &&
          normalizeEmail(s.shared_with_email) === normalizedEmail
      );
      if (existing) {
        existing.role = role;
      } else {
        shares.push({
          id: "sh_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          document_id: documentId,
          shared_with_email: normalizedEmail,
          role,
          created_at: new Date().toISOString(),
        });
      }
      setItem(STORAGE_KEY_SHARES, shares);
      return true;
    },

    async remove(documentId, email, currentUser) {
      const normalizedEmail = normalizeEmail(email);
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { error } = await supabase
            .from("document_shares")
            .delete()
            .eq("document_id", documentId)
            .eq("shared_with_email", normalizedEmail);
          if (error) throw error;
          return true;
        } catch (err) {
          throw normalizeApiError(err, "Could not remove collaborator.");
        }
      }

      await delay(20);
      const docs = getLocalDocs();
      const doc = docs.find((d) => String(d.id) === String(documentId));
      if (!doc || !isDocumentOwner(doc, currentUser)) {
        throw new Error("Only the document owner can manage sharing permissions.");
      }

      const shares = getLocalShares();
      const updated = shares.filter(
        (s) =>
          !(
            String(s.document_id) === String(documentId) &&
            normalizeEmail(s.shared_with_email) === normalizedEmail
          )
      );
      setItem(STORAGE_KEY_SHARES, updated);
      return true;
    },
  },

  // ----------------------------------------------------------------------------
  // VERSION HISTORY & SNAPSHOT RESTORE
  // ----------------------------------------------------------------------------
  versions: {
    async list(documentId, currentUser) {
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("document_versions")
            .select("*")
            .eq("document_id", documentId)
            .order("created_at", { ascending: false });
          if (error) throw error;
          return data || [];
        } catch (err) {
          throw normalizeApiError(err, "Could not load version history.");
        }
      }

      await delay(20);
      const docs = getLocalDocs();
      const shares = getLocalShares();
      const doc = docs.find((d) => String(d.id) === String(documentId));
      if (!doc || !canReadLocalDocument(doc, currentUser, shares)) {
        throw new Error("You do not have permission to view this document's version history.");
      }

      const versions = getLocalVersions();
      return versions
        .filter((v) => String(v.document_id) === String(documentId))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },

    async createSnapshot(documentId, title, content, currentUser) {
      if (!currentUser?.id) {
        throw normalizeApiError({ status: 401, message: "Unauthorized" });
      }

      const version = {
        document_id: documentId,
        title,
        content,
        created_by: currentUser.id,
        created_at: new Date().toISOString(),
      };

      if (isConfigured) {
        try {
          const { data, error } = await supabase
            .from("document_versions")
            .insert([version])
            .select()
            .single();
          if (error) throw error;
          return data;
        } catch (err) {
          throw normalizeApiError(err, "Failed to create version snapshot.");
        }
      }

      await delay(20);
      const docs = getLocalDocs();
      const shares = getLocalShares();
      const doc = docs.find((d) => String(d.id) === String(documentId));
      if (!doc || !canEditLocalDocument(doc, currentUser, shares)) {
        throw new Error("You do not have permission to create snapshots for this document.");
      }

      const versions = getLocalVersions();
      const newVersion = {
        ...version,
        id: "ver_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      };
      versions.unshift(newVersion);
      setItem(STORAGE_KEY_VERSIONS, versions.slice(0, 50));
      return newVersion;
    },
  },
};
