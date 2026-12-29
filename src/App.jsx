import React, { useEffect, useState } from "react";

const STORAGE_KEY = "attic_greek_api_entries_v1";
const API_KEY_STORAGE = "gemini_api_key_v1";
const MODEL_NAME = "gemini-3.5-flash-lite";

const INITIAL_ENTRIES = [
  {
    id: "sample-1",
    title: "Gnôthi Seautón",
    inputText: "Gnothi seauton kai meden agan.",
    atticGreek: "Γνῶθι σεαυτὸν καὶ μηδὲν ἄγαν.",
    phonetic: "GNOH-thee seh-ow-TON kai may-DEN AH-gahn.",
    translation: "Know thyself and nothing in excess.",
    updatedAt: "2026-12-29T12:00:00.000Z"
  }
];

export default function App() {
  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE) || "";
    } catch {
      return "";
    }
  });
  const [showKeyInput, setShowKeyInput] = useState(() => {
    try {
      return !localStorage.getItem(API_KEY_STORAGE);
    } catch {
      return true;
    }
  });

  const [entries, setEntries] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {}
    return INITIAL_ENTRIES;
  });

  const [activeId, setActiveId] = useState(INITIAL_ENTRIES[0].id);
  const [title, setTitle] = useState(INITIAL_ENTRIES[0].title);
  const [inputText, setInputText] = useState(INITIAL_ENTRIES[0].inputText);
  const [atticGreek, setAtticGreek] = useState(INITIAL_ENTRIES[0].atticGreek);
  const [phonetic, setPhonetic] = useState(INITIAL_ENTRIES[0].phonetic);
  const [translation, setTranslation] = useState(INITIAL_ENTRIES[0].translation);

  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedField, setCopiedField] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {}
  }, [entries]);

  function handleApiKeyChange(val) {
    setApiKey(val);
    try {
      localStorage.setItem(API_KEY_STORAGE, val.trim());
    } catch {}
  }

  function toast(m) {
    setStatusMsg(m);
    setTimeout(() => setStatusMsg((cur) => (cur === m ? "" : cur)), 3000);
  }

  async function handleTranslate() {
    const cleanInput = inputText.trim();
    if (!cleanInput) {
      toast("Enter Latinized Greek or Ancient Greek first");
      return;
    }
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setShowKeyInput(true);
      toast("Paste your Gemini API key above first");
      return;
    }

    setLoading(true);
    setStatusMsg("");

    const systemPrompt = `You are an expert Classical Attic Greek philologist and translator.
The user will provide EITHER:
1. Latinized / transliterated Ancient Greek (with or without macrons/accents, e.g. "Gnothi seauton" or "Menin aeide thea"), OR
2. Ancient Greek script (polytonic or monotonic, e.g. "Γνῶθι σεαυτόν" or "γνωθι σεαυτον").

Return a JSON object with exactly three string fields:
- "atticGreek": Accurate polytonic Attic Greek with full proper breathing marks, accents (acute, grave, circumflex), iota subscripts, and Greek punctuation (; for question mark, · for raised dot). If the input was already Greek, preserve the text while ensuring accurate polytonic diacritics.
- "phonetic": A clear, easy-to-read English phonetic pronunciation guide broken into syllables with hyphens and the stressed syllable in UPPERCASE (e.g., "GNOH-thee seh-ow-TON"). Use classical Attic pronunciation conventions (e.g., η = "ay", ω = "oh", υ = "u/oo", φ = "ph", θ = "th", χ = "kh").
- "translation": A natural, accurate English translation of the word, phrase, or sentence.`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${encodeURIComponent(cleanKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }]
            },
            contents: [
              {
                role: "user",
                parts: [{ text: cleanInput }]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  atticGreek: { type: "STRING" },
                  phonetic: { type: "STRING" },
                  translation: { type: "STRING" }
                },
                required: ["atticGreek", "phonetic", "translation"]
              }
            }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        const errMsg = data?.error?.message || `API error (${response.status})`;
        toast(errMsg);
        setLoading(false);
        return;
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        toast("Empty response from Gemini");
        setLoading(false);
        return;
      }

      const parsed = JSON.parse(rawText);
      setAtticGreek(parsed.atticGreek || "");
      setPhonetic(parsed.phonetic || "");
      setTranslation(parsed.translation || "");
      if (!title.trim() && parsed.atticGreek) {
        setTitle(parsed.atticGreek.split(/\s+/).slice(0, 4).join(" "));
      }
      toast("Translated with Gemini");
    } catch (err) {
      toast("Request failed: " + (err?.message || "Network error"));
    } finally {
      setLoading(false);
    }
  }

  function handleNew() {
    setActiveId(null);
    setTitle("");
    setInputText("");
    setAtticGreek("");
    setPhonetic("");
    setTranslation("");
    toast("New entry ready");
  }

  function handleSave() {
    const cleanInput = inputText.trim();
    if (!cleanInput && !atticGreek.trim()) {
      toast("Nothing to save yet");
      return;
    }
    const cleanTitle =
      title.trim() ||
      atticGreek.split(/\s+/).slice(0, 4).join(" ") ||
      cleanInput.split(/\s+/).slice(0, 4).join(" ") ||
      "Untitled Entry";
    const now = new Date().toISOString();

    if (activeId && entries.some((e) => e.id === activeId)) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === activeId
            ? { ...e, title: cleanTitle, inputText: cleanInput, atticGreek, phonetic, translation, updatedAt: now }
            : e
        )
      );
      toast("Updated entry");
    } else {
      const id = "entry-" + Date.now();
      setEntries((prev) => [
        { id, title: cleanTitle, inputText: cleanInput, atticGreek, phonetic, translation, updatedAt: now },
        ...prev
      ]);
      setActiveId(id);
      toast("Saved to device");
    }
    setTitle(cleanTitle);
  }

  function handleLoad(entry) {
    setActiveId(entry.id);
    setTitle(entry.title || "");
    setInputText(entry.inputText || "");
    setAtticGreek(entry.atticGreek || "");
    setPhonetic(entry.phonetic || "");
    setTranslation(entry.translation || "");
    setDrawerOpen(false);
    toast("Loaded entry");
  }

  function handleDelete(id, e) {
    e.stopPropagation();
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (activeId === id) setActiveId(null);
    toast("Deleted entry");
  }

  async function handleCopy(text, fieldName) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(""), 1500);
    } catch {
      toast("Clipboard unavailable");
    }
  }

  const pal = {
    bg: "#f5f5f7",
    card: "#ffffff",
    sub: "#f0f2f6",
    line: "#e2e5ec",
    fg: "#1d1d1f",
    mut: "#6e6e73",
    acc: "#0071e3",
    accFg: "#ffffff"
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: pal.bg,
        color: pal.fg,
        fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
        padding: "20px 16px 48px"
      }}
    >
      <div style={{ maxWidth: 1020, margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 16
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img
              src="Latinized_to_Attic.gif"
              alt="Attic Greek Translator"
              style={{
                width: 46,
                height: 46,
                borderRadius: 12,
                objectFit: "cover",
                border: "1px solid " + pal.line
              }}
            />
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Attic Greek Translator</h1>
              <div style={{ fontSize: 13, color: pal.mut }}>
                Bidirectional Latinized &amp; Polytonic Attic Greek • Phonetics &amp; Translation
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              onClick={() => setShowKeyInput((v) => !v)}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "1px solid " + pal.line,
                backgroundColor: pal.card,
                color: apiKey ? "#1e7e34" : "#c93b2b",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer"
              }}
            >
              {apiKey ? "API Key ✓" : "Set API Key"}
            </button>
            <button
              type="button"
              onClick={handleNew}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "1px solid " + pal.line,
                backgroundColor: pal.card,
                color: pal.fg,
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer"
              }}
            >
              + New
            </button>
            <button
              type="button"
              onClick={handleSave}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "none",
                backgroundColor: pal.acc,
                color: pal.accFg,
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer"
              }}
            >
              {activeId ? "Update" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "1px solid " + pal.line,
                backgroundColor: pal.card,
                color: pal.fg,
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer"
              }}
            >
              Saved ({entries.length})
            </button>
          </div>
        </header>

        {showKeyInput && (
          <div
            style={{
              backgroundColor: pal.card,
              border: "1px solid " + pal.line,
              borderRadius: 14,
              padding: "12px 14px",
              marginBottom: 14,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10
            }}
          >
            <div style={{ flex: "1 1 260px" }}>
              <label
                htmlFor="gemini-key"
                style={{ display: "block", fontSize: 11, fontWeight: 700, color: pal.mut, marginBottom: 4 }}
              >
                GEMINI API KEY (SAVED LOCALLY IN BROWSER)
              </label>
              <input
                id="gemini-key"
                type="password"
                value={apiKey}
                onChange={(e) => handleApiKeyChange(e.target.value)}
                placeholder="Paste AIzaSy... key from 1Password"
                style={{
                  width: "100%",
                  border: "1px solid " + pal.line,
                  borderRadius: 8,
                  padding: "7px 10px",
                  fontSize: 14,
                  backgroundColor: pal.sub,
                  color: pal.fg,
                  outline: "none"
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowKeyInput(false)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid " + pal.line,
                backgroundColor: pal.sub,
                color: pal.fg,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              Done
            </button>
          </div>
        )}

        {statusMsg && (
          <div
            style={{
              padding: "8px 14px",
              borderRadius: 10,
              backgroundColor: pal.sub,
              border: "1px solid " + pal.line,
              marginBottom: 12,
              fontSize: 13,
              color: pal.acc,
              fontWeight: 500
            }}
          >
            {statusMsg}
          </div>
        )}

        <div
          style={{
            backgroundColor: pal.card,
            border: "1px solid " + pal.line,
            borderRadius: 14,
            padding: "10px 14px",
            marginBottom: 14
          }}
        >
          <label
            htmlFor="entry-title"
            style={{ display: "block", fontSize: 11, fontWeight: 600, color: pal.mut, marginBottom: 4 }}
          >
            TITLE
          </label>
          <input
            id="entry-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Passage title..."
            style={{
              width: "100%",
              border: "none",
              outline: "none",
              backgroundColor: "transparent",
              color: pal.fg,
              fontSize: 15
            }}
          />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 14
          }}
        >
          {/* Left Column: Input */}
          <section
            style={{
              backgroundColor: pal.card,
              border: "1px solid " + pal.line,
              borderRadius: 16,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between"
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: pal.mut }}>
                  LATINIZED OR ATTIC GREEK INPUT
                </span>
                <span style={{ fontSize: 11, color: pal.mut }}>{inputText.length} chars</span>
              </div>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleTranslate();
                  }
                }}
                rows={9}
                placeholder="Type Latinized Greek (e.g., Gnothi seauton) OR paste Ancient Greek (e.g., Γνῶθι σεαυτόν)..."
                style={{
                  width: "100%",
                  resize: "vertical",
                  border: "none",
                  outline: "none",
                  backgroundColor: "transparent",
                  color: pal.fg,
                  fontSize: 17,
                  lineHeight: 1.65,
                  fontFamily: "inherit"
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 12,
                paddingTop: 12,
                borderTop: "1px solid " + pal.line
              }}
            >
              <span style={{ fontSize: 12, color: pal.mut }}>Shortcut: ⌘ + Enter</span>
              <button
                type="button"
                onClick={handleTranslate}
                disabled={loading}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: "none",
                  backgroundColor: loading ? pal.mut : pal.acc,
                  color: pal.accFg,
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: loading ? "wait" : "pointer"
                }}
              >
                {loading ? "Translating..." : "Translate & Analyze"}
              </button>
            </div>
          </section>

          {/* Right Column: Three Stacked Outputs */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* 1. Polytonic Attic Greek */}
            <section
              style={{
                backgroundColor: pal.card,
                border: "1px solid " + pal.line,
                borderRadius: 16,
                padding: 16
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: pal.mut }}>POLYTONIC ATTIC GREEK</span>
                <button
                  type="button"
                  onClick={() => handleCopy(atticGreek, "greek")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    border: "1px solid " + pal.line,
                    backgroundColor: pal.sub,
                    color: pal.fg,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  {copiedField === "greek" ? "Copied!" : "Copy"}
                </button>
              </div>
              <div
                style={{
                  minHeight: 54,
                  fontSize: 22,
                  lineHeight: 1.7,
                  fontFamily: "Palatino, Georgia, serif",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word"
                }}
              >
                {atticGreek || (
                  <span style={{ color: pal.mut, fontSize: 14, fontFamily: "inherit" }}>
                    Polytonic Attic Greek appears here...
                  </span>
                )}
              </div>
            </section>

            {/* 2. English Phonetic Equivalent */}
            <section
              style={{
                backgroundColor: pal.card,
                border: "1px solid " + pal.line,
                borderRadius: 16,
                padding: 16
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: pal.mut }}>
                  ENGLISH PHONETIC EQUIVALENT
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(phonetic, "phonetic")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    border: "1px solid " + pal.line,
                    backgroundColor: pal.sub,
                    color: pal.fg,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  {copiedField === "phonetic" ? "Copied!" : "Copy"}
                </button>
              </div>
              <div
                style={{
                  minHeight: 42,
                  fontSize: 16,
                  lineHeight: 1.6,
                  color: pal.fg,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word"
                }}
              >
                {phonetic || (
                  <span style={{ color: pal.mut, fontSize: 14 }}>
                    Syllable-stressed English pronunciation appears here...
                  </span>
                )}
              </div>
            </section>

            {/* 3. English Translation */}
            <section
              style={{
                backgroundColor: pal.card,
                border: "1px solid " + pal.line,
                borderRadius: 16,
                padding: 16
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: pal.mut }}>ENGLISH TRANSLATION</span>
                <button
                  type="button"
                  onClick={() => handleCopy(translation, "translation")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    border: "1px solid " + pal.line,
                    backgroundColor: pal.sub,
                    color: pal.fg,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  {copiedField === "translation" ? "Copied!" : "Copy"}
                </button>
              </div>
              <div
                style={{
                  minHeight: 42,
                  fontSize: 16,
                  lineHeight: 1.6,
                  color: pal.fg,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word"
                }}
              >
                {translation || (
                  <span style={{ color: pal.mut, fontSize: 14 }}>
                    English translation appears here...
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Saved Entries Drawer */}
        {drawerOpen && (
          <div
            onClick={() => setDrawerOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.45)",
              display: "flex",
              justifyContent: "flex-end",
              zIndex: 50
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: 420,
                height: "100%",
                backgroundColor: pal.card,
                color: pal.fg,
                padding: 20,
                overflowY: "auto",
                borderLeft: "1px solid " + pal.line
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16
                }}
              >
                <h2 style={{ margin: 0, fontSize: 18 }}>Saved Entries ({entries.length})</h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid " + pal.line,
                    backgroundColor: pal.sub,
                    color: pal.fg,
                    cursor: "pointer"
                  }}
                >
                  Close
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    onClick={() => handleLoad(entry)}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid " + (entry.id === activeId ? pal.acc : pal.line),
                      backgroundColor: pal.sub,
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{entry.title}</strong>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(entry.id, e)}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#e04848",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer"
                        }}
                      >
                        Delete
                      </button>
                    </div>
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 16,
                        fontFamily: "Palatino, Georgia, serif"
                      }}
                    >
                      {entry.atticGreek}
                    </div>
                    {entry.translation && (
                      <div style={{ marginTop: 4, fontSize: 13, color: pal.mut }}>{entry.translation}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
