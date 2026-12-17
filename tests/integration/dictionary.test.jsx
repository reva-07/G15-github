import { screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import Editor from "../../src/pages/Editor";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import { api } from "../../src/services/api";
import {
  extractSelectedWord,
  normalizeDictionaryEntries,
} from "../../src/services/dictionaryService";
import { useDocumentStore } from "../../src/store/documentStore";
import { renderWithProviders, MOCK_USER, createMockDoc } from "../testUtils";

function renderEditorWithDoc(doc) {
  jest.spyOn(api.auth, "getSession").mockResolvedValue({ user: MOCK_USER });
  jest.spyOn(api.documents, "getById").mockResolvedValue(doc);

  return renderWithProviders(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/documents/:id" element={<Editor />} />
      </Route>
    </Routes>,
    { initialEntries: [`/documents/${doc.id}`] }
  );
}

function selectTextInEditor(paper, targetWord) {
  const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const idx = node.textContent.indexOf(targetWord);
    if (idx !== -1) {
      const range = document.createRange();
      range.setStart(node, idx);
      range.setEnd(node, idx + targetWord.length);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return range;
    }
  }
  throw new Error(`Could not find text "${targetWord}" in editor`);
}

describe("Dictionary API Service & Editor Integration", () => {
  const originalFetch = global.fetch;
  const originalAudio = global.Audio;

  beforeEach(() => {
    useDocumentStore.getState().resetStore();
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
    global.Audio = originalAudio;
    jest.restoreAllMocks();
    useDocumentStore.getState().resetStore();
  });

  it("extracts and cleans selected words safely", () => {
    expect(extractSelectedWord("  beautiful, ")).toBe("beautiful");
    expect(extractSelectedWord("\"run!\"")).toBe("run");
    expect(extractSelectedWord("   ")).toBe("");
    expect(extractSelectedWord("...")).toBe("");
  });

  it("normalizes partial API payloads without crashing on missing fields", () => {
    const normalized = normalizeDictionaryEntries(
      [
        {
          word: "ephemeral",
          meanings: [
            {
              partOfSpeech: "adjective",
              definitions: [{ definition: "Lasting for a very short time." }],
            },
          ],
        },
      ],
      "ephemeral"
    );

    expect(normalized.found).toBe(true);
    expect(normalized.word).toBe("ephemeral");
    expect(normalized.phonetic).toBe("");
    expect(normalized.audioUrl).toBe("");
    expect(normalized.meanings[0].synonyms).toEqual([]);
    expect(normalized.meanings[0].antonyms).toEqual([]);
  });

  it("prompts the user when Dictionary is clicked with no selected word", async () => {
    const user = userEvent.setup();
    const doc = createMockDoc({
      id: "doc_dict_empty",
      content: "<p>Beautiful sunshine today</p>",
    });
    renderEditorWithDoc(doc);

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Document content" })).toBeInTheDocument();
    });

    window.getSelection().removeAllRanges();
    await user.click(screen.getByRole("button", { name: "Dictionary" }));

    expect(
      screen.getByText("Please select a word in the document first.")
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Document content" }).innerHTML).toBe(
      "<p>Beautiful sunshine today</p>"
    );
  });

  it("fetches and displays definition, audio, examples, synonyms, antonyms and preserves editor selection", async () => {
    const user = userEvent.setup();
    const playMock = jest.fn().mockResolvedValue(undefined);
    const pauseMock = jest.fn();
    global.Audio = jest.fn().mockImplementation(() => ({
      play: playMock,
      pause: pauseMock,
      currentTime: 0,
    }));

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          word: "beautiful",
          phonetic: "/ˈbjuːtɪfəl/",
          phonetics: [
            {
              text: "/ˈbjuːtɪfəl/",
              audio: "https://api.dictionaryapi.dev/media/pronunciations/en/beautiful-us.mp3",
            },
          ],
          meanings: [
            {
              partOfSpeech: "adjective",
              definitions: [
                {
                  definition: "Attractive and possessing beauty.",
                  example: "It is a beautiful morning.",
                  synonyms: ["lovely"],
                  antonyms: ["ugly"],
                },
              ],
              synonyms: ["gorgeous", "lovely"],
              antonyms: ["unattractive"],
            },
          ],
        },
      ],
    });

    const doc = createMockDoc({
      id: "doc_dict_1",
      content: "<p>What a beautiful morning to write.</p>",
    });
    const updateSpy = jest.spyOn(api.documents, "update");
    renderEditorWithDoc(doc);

    const paper = await screen.findByRole("textbox", { name: "Document content" });
    selectTextInEditor(paper, "beautiful");

    await user.click(screen.getByRole("button", { name: "Dictionary" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "https://api.dictionaryapi.dev/api/v2/entries/en/beautiful",
        expect.any(Object)
      );
    });

    expect(await screen.findByRole("dialog", { name: 'Dictionary · "beautiful"' })).toBeInTheDocument();
    expect(screen.getByText("/ˈbjuːtɪfəl/")).toBeInTheDocument();
    expect(screen.getByText("adjective")).toBeInTheDocument();
    expect(screen.getByText("Attractive and possessing beauty.")).toBeInTheDocument();
    expect(screen.getByText(/It is a beautiful morning\./)).toBeInTheDocument();
    expect(screen.getByText("gorgeous")).toBeInTheDocument();
    expect(screen.getByText("ugly")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Listen to pronunciation" }));
    expect(global.Audio).toHaveBeenCalledWith(
      "https://api.dictionaryapi.dev/media/pronunciations/en/beautiful-us.mp3"
    );
    expect(playMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Document content and selection preserved; no document update triggered
    expect(paper.innerHTML).toBe("<p>What a beautiful morning to write.</p>");
    expect(window.getSelection().toString()).toBe("beautiful");
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("shows friendly message when word is not found and handles network errors", async () => {
    const user = userEvent.setup();
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({
          title: "No Definitions Found",
          message: "Sorry pal, we couldn't find definitions for the word you were looking for.",
        }),
      })
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const doc = createMockDoc({
      id: "doc_dict_2",
      content: "<p>Testing xzqpw word and run.</p>",
    });
    renderEditorWithDoc(doc);

    const paper = await screen.findByRole("textbox", { name: "Document content" });
    selectTextInEditor(paper, "xzqpw");

    await user.click(screen.getByRole("button", { name: "Dictionary" }));
    expect(await screen.findByRole("heading", { name: "Word Not Found" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));

    // Network failure case
    selectTextInEditor(paper, "run");
    await user.click(screen.getByRole("button", { name: "Dictionary" }));
    expect(
      await screen.findByText(/Unable to reach the dictionary service/i)
    ).toBeInTheDocument();
  });
});
