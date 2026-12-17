/**
 * Normalizes Supabase / network / local API errors into user-friendly messages.
 */
export function normalizeApiError(
  error,
  fallbackMessage = "An unexpected error occurred. Please try again."
) {
  if (!error) return new Error(fallbackMessage);

  const rawMessage = String(error.message || "");
  const code = String(error.code || "");
  const status = Number(error.status || 0);
  const lower = rawMessage.toLowerCase();

  if (
    error.name === "TypeError" ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed")
  ) {
    return new Error(
      "Network connection failed. Please check your internet connection and try again."
    );
  }

  if (
    status === 401 ||
    lower.includes("unauthorized") ||
    lower.includes("not authenticated") ||
    lower.includes("jwt") ||
    lower.includes("invalid login credentials")
  ) {
    if (lower.includes("invalid login credentials")) {
      return new Error(
        "Invalid email or password. Please check your credentials and try again."
      );
    }
    return new Error("Your session is invalid or has expired. Please log in again.");
  }

  if (
    status === 403 ||
    code === "42501" ||
    lower.includes("row-level security") ||
    lower.includes("permission denied") ||
    lower.includes("access denied")
  ) {
    return new Error("You do not have permission to perform this action.");
  }

  if (code === "PGRST116" || status === 404 || lower.includes("not found")) {
    return new Error(
      "The requested document could not be found or you do not have access."
    );
  }

  if (
    code === "23505" ||
    lower.includes("already exists") ||
    lower.includes("duplicate key") ||
    lower.includes("user already registered")
  ) {
    return new Error(
      rawMessage.includes("email") || lower.includes("registered")
        ? "An account with this email already exists."
        : "This record already exists."
    );
  }

  if (
    rawMessage &&
    !lower.includes("postgres") &&
    !lower.includes("schema") &&
    !lower.includes("sql")
  ) {
    return new Error(rawMessage);
  }

  return new Error(fallbackMessage);
}
