import {
  countWordsAndChars,
  extractPlainText,
  normalizeUrl,
  formatRelativeTime,
  createEmptyDocument,
} from "../../src/utils/documentUtils";

describe("documentUtils", () => {
  describe("countWordsAndChars", () => {
    it("counts words and characters after stripping HTML tags", () => {
      const result = countWordsAndChars("<h1>Title</h1><p>Hello   world!</p>");
      expect(result).toEqual({ words: 3, chars: 21 });
    });

    it("returns zeros for empty or whitespace-only HTML", () => {
      expect(countWordsAndChars("")).toEqual({ words: 0, chars: 0 });
      expect(countWordsAndChars("<p>   </p>")).toEqual({ words: 0, chars: 0 });
    });
  });

  describe("extractPlainText", () => {
    it("extracts plain text from rich HTML content", () => {
      expect(extractPlainText("<p>Hello <strong>React</strong></p>")).toBe("Hello React");
    });

    it("returns default placeholder for empty HTML", () => {
      expect(extractPlainText("")).toBe("Start writing your document...");
      expect(extractPlainText("<p>   </p>")).toBe("Start writing your document...");
    });
  });

  describe("normalizeUrl", () => {
    it("accepts valid http, https, mailto, and tel URLs", () => {
      expect(normalizeUrl("https://example.com/docs")).toBe("https://example.com/docs");
      expect(normalizeUrl("http://localhost:3000")).toBe("http://localhost:3000/");
      expect(normalizeUrl("mailto:user@example.com")).toBe("mailto:user@example.com");
      expect(normalizeUrl("tel:+1234567890")).toBe("tel:+1234567890");
    });

    it("auto-normalizes plain domain names to https", () => {
      expect(normalizeUrl("google.com")).toBe("https://google.com/");
    });

    it("rejects dangerous protocols and invalid inputs", () => {
      expect(normalizeUrl("javascript:alert(1)")).toBeNull();
      expect(normalizeUrl("data:text/html,<script>")).toBeNull();
      expect(normalizeUrl("vbscript:msgbox(1)")).toBeNull();
      expect(normalizeUrl("file:///etc/passwd")).toBeNull();
      expect(normalizeUrl("")).toBeNull();
      expect(normalizeUrl("notadomain")).toBeNull();
    });
  });

  describe("formatRelativeTime", () => {
    it("formats recent timestamps accurately", () => {
      expect(formatRelativeTime("")).toBe("recently");
      expect(formatRelativeTime(new Date().toISOString())).toBe("just now");

      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(twoHoursAgo)).toBe("2h ago");

      const oneDayAgo = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(oneDayAgo)).toBe("yesterday");
    });
  });

  describe("createEmptyDocument", () => {
    it("creates a document from the selected template", () => {
      const doc = createEmptyDocument("blank");
      expect(doc.id).toBeTruthy();
      expect(doc.title).toBe("Untitled document");
      expect(doc.is_starred).toBe(false);
      expect(doc.is_trashed).toBe(false);
      expect(doc.content).toContain("Start typing");
    });
  });
});
