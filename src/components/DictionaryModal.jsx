import { useState, useEffect, useRef, useCallback } from "react";
import Modal from "./Modal";
import { fetchWordDefinition } from "../services/dictionaryService";

export default function DictionaryModal({ isOpen, onClose, word }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const audioRef = useRef(null);

  const stopAudioElement = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    stopAudioElement();
    setIsPlayingAudio(false);
    setAudioError("");
    onClose();
  }, [onClose, stopAudioElement]);

  useEffect(() => {
    if (!isOpen) {
      stopAudioElement();
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function loadDefinition() {
      stopAudioElement();
      setIsPlayingAudio(false);
      setAudioError("");

      if (!word) {
        setLoading(false);
        setError("Please select a word in the document first.");
        setResult(null);
        return;
      }

      setLoading(true);
      setError("");
      setResult(null);

      try {
        const data = await fetchWordDefinition(word, { signal: controller.signal });
        if (active) {
          setResult(data);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (active) {
          setError(err?.message || "Failed to look up the selected word.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDefinition();

    return () => {
      active = false;
      controller.abort();
      stopAudioElement();
    };
  }, [isOpen, word, retryCount, stopAudioElement]);

  async function handlePlayAudio() {
    if (!result?.audioUrl) return;
    setAudioError("");

    if (isPlayingAudio && audioRef.current) {
      stopAudioElement();
      setIsPlayingAudio(false);
      return;
    }

    try {
      stopAudioElement();
      const audio = new Audio(result.audioUrl);
      audioRef.current = audio;

      audio.onended = () => {
        setIsPlayingAudio(false);
      };
      audio.onerror = () => {
        setIsPlayingAudio(false);
        setAudioError("Pronunciation audio could not be played.");
      };

      setIsPlayingAudio(true);
      await audio.play();
    } catch {
      setIsPlayingAudio(false);
      setAudioError("Audio playback is unavailable in this browser.");
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCloseModal}
      title={word ? `Dictionary · "${word}"` : "Dictionary"}
      maxWidth="580px"
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
          <button type="button" className="btn-clay" onClick={handleCloseModal}>
            Close
          </button>
        </div>
      }
    >
      <div className="dictionary-modal-content">
        {loading && (
          <div className="dictionary-loading" role="status" aria-live="polite">
            <div className="loading-spinner" />
            <p>Looking up &ldquo;{word}&rdquo;...</p>
          </div>
        )}

        {!loading && error && (
          <div className="dictionary-status-card" role="alert">
            <div className="auth-alert-box" style={{ marginBottom: "14px" }}>
              <span>⚠</span>
              <span>{error}</span>
            </div>
            {word && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setRetryCount((c) => c + 1)}
              >
                Retry Lookup
              </button>
            )}
          </div>
        )}

        {!loading && !error && result && !result.found && (
          <div className="dictionary-not-found" role="status">
            <div className="dictionary-not-found-icon" aria-hidden="true">
              📖
            </div>
            <h3>Word Not Found</h3>
            <p>{result.message}</p>
            <p className="dictionary-not-found-hint">
              Check the spelling or select a different English word in your document.
            </p>
          </div>
        )}

        {!loading && !error && result && result.found && (
          <div className="dictionary-result">
            <div className="dictionary-word-header">
              <div>
                <h3 className="dictionary-word-title">{result.word}</h3>
                {result.phonetic && (
                  <span className="dictionary-phonetic">{result.phonetic}</span>
                )}
              </div>

              {result.audioUrl && (
                <button
                  type="button"
                  className="btn-ghost dictionary-audio-btn"
                  onClick={handlePlayAudio}
                  aria-label={isPlayingAudio ? "Stop pronunciation" : "Listen to pronunciation"}
                >
                  <span aria-hidden="true">{isPlayingAudio ? "⏸" : "🔊"}</span>
                  <span>{isPlayingAudio ? "Playing..." : "Listen"}</span>
                </button>
              )}
            </div>

            {audioError && (
              <p className="dictionary-audio-error" role="status">
                {audioError}
              </p>
            )}

            <div className="dictionary-meanings-list">
              {result.meanings.map((meaning, mIdx) => (
                <section
                  key={`${meaning.partOfSpeech}-${mIdx}`}
                  className="dictionary-meaning-section"
                >
                  <div className="dictionary-pos-row">
                    <span className="dictionary-pos-badge">{meaning.partOfSpeech}</span>
                  </div>

                  <ol className="dictionary-definitions-list">
                    {meaning.definitions.map((def, dIdx) => (
                      <li key={dIdx} className="dictionary-definition-item">
                        <p className="dictionary-definition-text">{def.definition}</p>
                        {def.example && (
                          <p className="dictionary-example">&ldquo;{def.example}&rdquo;</p>
                        )}
                      </li>
                    ))}
                  </ol>

                  {meaning.synonyms.length > 0 && (
                    <div className="dictionary-tags-row">
                      <span className="dictionary-tags-label">Synonyms:</span>
                      <div className="dictionary-tags-list">
                        {meaning.synonyms.slice(0, 10).map((syn) => (
                          <span key={syn} className="dictionary-tag dictionary-tag-syn">
                            {syn}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {meaning.antonyms.length > 0 && (
                    <div className="dictionary-tags-row">
                      <span className="dictionary-tags-label">Antonyms:</span>
                      <div className="dictionary-tags-list">
                        {meaning.antonyms.slice(0, 10).map((ant) => (
                          <span key={ant} className="dictionary-tag dictionary-tag-ant">
                            {ant}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
