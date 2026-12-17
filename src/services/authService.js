import { supabase, isConfigured } from "./supabase.js";
import { getItem, setItem, removeItem } from "../utils/Storage.js";
import { normalizeApiError } from "../utils/apiError.js";
import {
  normalizeEmail,
  isValidEmail,
  generateUserId,
  createPasswordSalt,
  hashPassword,
  verifyStoredPassword,
} from "../utils/authUtils.js";

export const STORAGE_KEY_USERS = "gdocs_users";
export const STORAGE_KEY_AUTH = "gdocs_auth";
export const LEGACY_STORAGE_KEY_AUTH_SESSION = "gdocs_auth_session";
export const LEGACY_STORAGE_KEY_AUTH_USER = "authUser";

const delay = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

function createSeedUser({ id, email, password, name }) {
  const salt = createPasswordSalt();
  return {
    id,
    email: normalizeEmail(email),
    name,
    passwordSalt: salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
}

function migratePlaintextPasswords(users) {
  let changed = false;
  const migrated = users.map((user) => {
    if (!user || typeof user !== "object") return user;
    const normalized = normalizeEmail(user.email);
    const hasPlainPassword = typeof user.password === "string";
    const needsHash = hasPlainPassword && (!user.passwordHash || !user.passwordSalt);

    if (!needsHash && user.email === normalized && !hasPlainPassword) {
      return user;
    }

    changed = true;
    const nextUser = {
      ...user,
      email: normalized || user.email,
    };

    if (needsHash) {
      const salt = createPasswordSalt();
      nextUser.passwordSalt = salt;
      nextUser.passwordHash = hashPassword(user.password, salt);
    }
    delete nextUser.password;
    return nextUser;
  });

  if (changed) {
    setItem(STORAGE_KEY_USERS, migrated);
  }
  return migrated;
}

export function getLocalUsers() {
  const users = getItem(STORAGE_KEY_USERS, null);
  if (!users || !Array.isArray(users) || users.length === 0) {
    const initialUsers = [
      createSeedUser({
        id: "u_demo_1",
        email: "demo@gdocs.lite",
        password: "password123",
        name: "Bhumi (Demo)",
      }),
      createSeedUser({
        id: "u_collab_eval",
        email: "evaluator@college.edu",
        password: "password123",
        name: "Team Coordinator (Faculty)",
      }),
    ];
    setItem(STORAGE_KEY_USERS, initialUsers);
    return initialUsers;
  }

  return migratePlaintextPasswords(users);
}

function persistLocalSession(sessionUser) {
  setItem(STORAGE_KEY_AUTH, sessionUser);
  setItem(LEGACY_STORAGE_KEY_AUTH_SESSION, sessionUser);
  setItem(LEGACY_STORAGE_KEY_AUTH_USER, sessionUser);
}

function clearLocalSession() {
  removeItem(STORAGE_KEY_AUTH);
  removeItem(LEGACY_STORAGE_KEY_AUTH_SESSION);
  removeItem(LEGACY_STORAGE_KEY_AUTH_USER);
}

function toPublicUser(userRecord) {
  return {
    id: userRecord.id,
    email: userRecord.email,
    name: userRecord.name,
  };
}

export const authService = {
  async getSession() {
    if (isConfigured) {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data?.session?.user) return { user: null };
        const user = data.session.user;
        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.user_metadata?.name || user.email.split("@")[0],
          },
        };
      } catch (err) {
        throw normalizeApiError(err, "Could not verify your session.");
      }
    }

    await delay(20);
    const rawSession =
      getItem(STORAGE_KEY_AUTH, null) ||
      getItem(LEGACY_STORAGE_KEY_AUTH_SESSION, null) ||
      getItem(LEGACY_STORAGE_KEY_AUTH_USER, null);

    if (!rawSession || !rawSession.email) {
      return { user: null };
    }

    const users = getLocalUsers();
    const sessionEmail = normalizeEmail(rawSession.email);
    const registeredUser = users.find(
      (u) =>
        (rawSession.id && String(u.id) === String(rawSession.id)) ||
        normalizeEmail(u.email) === sessionEmail
    );

    if (!registeredUser) {
      clearLocalSession();
      return { user: null };
    }

    const sessionUser = toPublicUser(registeredUser);
    persistLocalSession(sessionUser);
    return { user: sessionUser };
  },

  async register({ email, password, name }) {
    const normalizedEmail = normalizeEmail(email);
    const trimmedName = String(name || "").trim();

    if (!trimmedName) {
      throw new Error("Full name is required.");
    }
    if (!normalizedEmail) {
      throw new Error("Email is required.");
    }
    if (!isValidEmail(normalizedEmail)) {
      throw new Error("Please enter a valid email address.");
    }
    if (!password) {
      throw new Error("Password is required.");
    }
    if (password.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }

    if (isConfigured) {
      try {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { name: trimmedName },
          },
        });
        if (error) throw error;
        const user = data?.user;
        if (user && Array.isArray(user.identities) && user.identities.length === 0) {
          throw new Error("An account with this email already exists.");
        }
        return {
          user: user
            ? {
                id: user.id,
                email: user.email,
                name: user.user_metadata?.name || trimmedName,
              }
            : null,
          requiresEmailConfirmation: !data?.session,
        };
      } catch (err) {
        throw normalizeApiError(err, "Registration failed. Please try again.");
      }
    }

    await delay(100);
    const users = getLocalUsers();
    if (users.some((u) => normalizeEmail(u.email) === normalizedEmail)) {
      throw new Error("An account with this email already exists.");
    }

    let uniqueId = generateUserId();
    while (users.some((u) => String(u.id) === uniqueId)) {
      uniqueId = generateUserId();
    }

    const salt = createPasswordSalt();
    const newUser = {
      id: uniqueId,
      email: normalizedEmail,
      name: trimmedName,
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    setItem(STORAGE_KEY_USERS, users);

    const sessionUser = toPublicUser(newUser);
    persistLocalSession(sessionUser);
    return { user: sessionUser };
  },

  async login({ email, password }) {
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      throw new Error("Email is required.");
    }
    if (!isValidEmail(normalizedEmail)) {
      throw new Error("Please enter a valid email address.");
    }
    if (!password) {
      throw new Error("Password is required.");
    }

    if (isConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        const user = data?.user;
        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.user_metadata?.name || user.email.split("@")[0],
          },
        };
      } catch (err) {
        throw normalizeApiError(err, "Failed to log in. Please try again.");
      }
    }

    await delay(100);
    const users = getLocalUsers();
    const existingUser = users.find(
      (u) => normalizeEmail(u.email) === normalizedEmail
    );

    if (!existingUser) {
      throw new Error("No account found with this email. Please register first.");
    }

    if (!verifyStoredPassword(password, existingUser)) {
      throw new Error("Incorrect password. Please try again.");
    }

    const sessionUser = toPublicUser(existingUser);
    persistLocalSession(sessionUser);
    return { user: sessionUser };
  },

  async logout() {
    if (isConfigured) {
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        return true;
      } catch (err) {
        throw normalizeApiError(err, "Could not log out cleanly.");
      }
    }

    await delay(20);
    clearLocalSession();
    return true;
  },
};
