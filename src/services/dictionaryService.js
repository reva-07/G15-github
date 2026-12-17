/**
 * Free Dictionary API service client
 * Uses https://api.dictionaryapi.dev/api/v2/entries/en/{word}
 */

const DICTIONARY_API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";

/**
 * Extracts and cleans a single selected word from raw editor selection text.
 * Strips surrounding whitespace and non-word punctuation while preserving
 * internal hyphens/apostrophes (e.g., "well-known", "don't").
 */
export function extractSelectedWord(rawSelection) {
  if (!rawSelection || typeof rawSelection !== "string") return "";
  const trimmed = rawSelection.trim();
  if (!trimmed) return "";

  const firstToken = trimmed.split(/\s+/)[0] || "";
  const cleaned = firstToken.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "");
  if (!cleaned || !/[a-zA-Z]/.test(cleaned)) {
    return "";
  }
  return cleaned;
}

function normalizeAudioUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return "";
}

function uniqueStrings(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

/**
 * Normalizes raw entries from dictionaryapi.dev into a resilient view model
 * that gracefully handles missing phonetics, audio, examples, synonyms, or antonyms.
 */
export function normalizeDictionaryEntries(entries, fallbackWord) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      found: false,
      word: fallbackWord,
      message: `No definitions found for "${fallbackWord}".`,
    };
  }

  const primary = entries[0] || {};
  const allPhonetics = entries.flatMap((entry) =>
    Array.isArray(entry?.phonetics) ? entry.phonetics : []
  );

  const phonetic =
    (typeof primary.phonetic === "string" && primary.phonetic.trim()) ||
    allPhonetics.find((p) => typeof p?.text === "string" && p.text.trim())?.text?.trim() ||
    "";

  const audioUrl =
    allPhonetics
      .map((p) => normalizeAudioUrl(p?.audio))
      .find((url) => Boolean(url)) || "";

  const meanings = [];
  for (const entry of entries) {
    const rawMeanings = Array.isArray(entry?.meanings) ? entry.meanings : [];
    for (const meaning of rawMeanings) {
      const partOfSpeech =
        typeof meaning?.partOfSpeech === "string" && meaning.partOfSpeech.trim()
          ? meaning.partOfSpeech.trim()
          : "definition";

      const rawDefs = Array.isArray(meaning?.definitions) ? meaning.definitions : [];
      const definitions = rawDefs
        .filter((d) => typeof d?.definition === "string" && d.definition.trim())
        .map((d) => ({
          definition: d.definition.trim(),
          example: typeof d.example === "string" ? d.example.trim() : "",
          synonyms: uniqueStrings(Array.isArray(d.synonyms) ? d.synonyms : []),
          antonyms: uniqueStrings(Array.isArray(d.antonyms) ? d.antonyms : []),
        }));

      if (definitions.length === 0) continue;

      const synonyms = uniqueStrings([
        ...(Array.isArray(meaning?.synonyms) ? meaning.synonyms : []),
        ...definitions.flatMap((d) => d.synonyms),
      ]);

      const antonyms = uniqueStrings([
        ...(Array.isArray(meaning?.antonyms) ? meaning.antonyms : []),
        ...definitions.flatMap((d) => d.antonyms),
      ]);

      meanings.push({
        partOfSpeech,
        definitions,
        synonyms,
        antonyms,
      });
    }
  }

  if (meanings.length === 0) {
    return {
      found: false,
      word: primary.word || fallbackWord,
      message: `No definitions found for "${fallbackWord}".`,
    };
  }

  return {
    found: true,
    word: (typeof primary.word === "string" && primary.word.trim()) || fallbackWord,
    phonetic,
    audioUrl,
    meanings,
  };
}

/**
 * Fetches word definition data from dictionaryapi.dev.
 */
export async function fetchWordDefinition(rawWord, { signal } = {}) {
  const cleanWord = extractSelectedWord(rawWord);
  if (!cleanWord) {
    throw new Error("Please select a word in the document first.");
  }

  let response;
  try {
    response = await fetch(
      `${DICTIONARY_API_BASE}/${encodeURIComponent(cleanWord.toLowerCase())}`,
      { signal }
    );
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error(
      "Unable to reach the dictionary service. Please check your internet connection and try again.",
      { cause: err }
    );
  }

  if (response.status === 404) {
    let apiMessage = "";
    try {
      const errData = await response.json();
      if (typeof errData?.message === "string") {
        apiMessage = errData.message;
      }
    } catch {
      // Ignore invalid/empty JSON error bodies from 404 responses
    }
    return {
      found: false,
      word: cleanWord,
      message:
        apiMessage ||
        `Sorry, we couldn't find definitions for "${cleanWord}".`,
    };
  }

  if (!response.ok) {
    throw new Error("Dictionary service returned an error. Please try again shortly.");
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    throw new Error("Received an unexpected response from the dictionary service.", {
      cause: err,
    });
  }

  return normalizeDictionaryEntries(data, cleanWord);
}
