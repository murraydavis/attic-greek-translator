import React, { useEffect, useState } from "react";

const STORAGE_KEY = "attic_greek_api_entries_v1";
const API_KEY_STORAGE = "gemini_api_key_v1";
const MODEL_NAME = "gemini-3.5-flash-lite";

const INITIAL_ENTRIES = [
  {
    id: "sample-1",
    latinizedGreek: "Gnôthi seautón kaì mēdèn ágan.",
    atticGreek: "Γνῶθι σεαυτὸν καὶ μηδὲν ἄγαν.",
    phonetic: "GNOH-thee seh-ow-TON kai may-DEN AH-gahn.",
    translation: "Know thyself and nothing in excess.",
    parsing:
      '• Γνῶθι — verb, 2nd sg. aorist active imperative of γιγνώσκω ("know!")\n• σεαυτόν — reflexive pronoun, masc. acc. sg. of σεαυτοῦ ("yourself")\n• καί — coordinating conjunction ("and")\n• μηδέν — adverbial acc. neut. sg. of μηδείς ("nothing, not at all")\n• ἄγαν — adverb ("in excess, too much")',
    updatedAt: "2026-12-29T12:00:00.000Z"
  }
];


function formatParsingBySentence(rawParsing, atticText) {
  const flatLines = Array.isArray(rawParsing)
    ? rawParsing.flat().map((s) => String(s).trim()).filter(Boolean)
    : String(rawParsing || "")
        .split(/\r?\n+/)
        .map((s) => s.trim())
        .filter(Boolean);

  if (!flatLines.length) return "";

  const sentences = String(atticText || "")
    .split(/(?<=[.;!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) return flatLines.join("\n");

  const breakAfterIndices = new Set();
  let runningWords = 0;
  for (let i = 0; i < sentences.length - 1; i++) {
    const wordsInSentence = sentences[i]
      .replace(/[.,·;!?;:"“”‘’()\[\]—–-]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    runningWords += wordsInSentence;
    if (runningWords > 0 && runningWords < flatLines.length) {
      breakAfterIndices.add(runningWords - 1);
    }
  }

  return flatLines
    .map((line, idx) => (breakAfterIndices.has(idx) ? line + "\n" : line))
    .join("\n");
}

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
  const [lastEdited, setLastEdited] = useState("latinized");
  const [latinizedGreek, setLatinizedGreek] = useState(INITIAL_ENTRIES[0].latinizedGreek);
  const [atticGreek, setAtticGreek] = useState(INITIAL_ENTRIES[0].atticGreek);
  const [phonetic, setPhonetic] = useState(INITIAL_ENTRIES[0].phonetic);
  const [translation, setTranslation] = useState(INITIAL_ENTRIES[0].translation);
  const [parsing, setParsing] = useState(INITIAL_ENTRIES[0].parsing);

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
    setTimeout(() => setStatusMsg((cur) => (cur === m ? "" : cur)), 3500);
  }

  function resolveSource() {
    const lat = latinizedGreek.trim();
    const att = atticGreek.trim();
    if (lat && !att) return { field: "latinized", text: lat };
    if (att && !lat) return { field: "attic", text: att };
    if (lat && att) {
      return lastEdited === "attic"
        ? { field: "attic", text: att }
        : { field: "latinized", text: lat };
    }
    return { field: null, text: "" };
  }

  async function handleTranslate(explicitSource) {
    if (loading) return;

    let sourceField = explicitSource;
    let sourceText = "";

    if (sourceField === "latinized" && latinizedGreek.trim()) {
      sourceText = latinizedGreek.trim();
    } else if (sourceField === "attic" && atticGreek.trim()) {
      sourceText = atticGreek.trim();
    } else {
      const resolved = resolveSource();
      sourceField = resolved.field;
      sourceText = resolved.text;
    }

    if (!sourceText) {
      toast("Enter Latinized Greek or Polytonic Attic Greek first");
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

    if (sourceField === "latinized") {
      setAtticGreek("");
    } else {
      setLatinizedGreek("");
    }
    setPhonetic("");
    setTranslation("");
    setParsing("");

    const systemPrompt = `You are an expert Classical Attic Greek philologist and translator.
The user will provide EITHER Latinized/transliterated Ancient Greek OR Ancient Greek script (polytonic or monotonic).

Return a JSON object with exactly five string fields:
- "latinizedGreek": Standard scholarly Latinized transliteration of the Attic Greek with macrons on long vowels (ē, ō, ā, ī, ū), acute/grave/circumflex accents, diaereses, and rough breathing marked with "h".
- "atticGreek": Accurate polytonic Attic Greek with full proper breathing marks, accents (acute, grave, circumflex), iota subscripts, and Greek punctuation (; for question mark, · for raised dot).
- "phonetic": A clear, easy-to-read English phonetic pronunciation guide broken into syllables with hyphens and the stressed syllable in UPPERCASE (e.g., "HEN OI-da HO-tee oo-DEN OI-da."). Use classical Attic pronunciation conventions.
- "translation": A natural, accurate English translation of the word, phrase, or sentence.
- "parsing": An array of sentences, where each element is an array of concise word-by-word morphological gloss strings (one string per word, NO markdown tables). Each word string must follow: "• [Greek form] — [part of speech], [gender/case/number or tense/voice/mood/person/number] of [dictionary lemma] (\"[contextual gloss]\")" or for uninflected words: "• [Greek form] — [part of speech] (\"[gloss]\")". Group each sentence into its own inner array so sentences are clearly separated.`;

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
                parts: [{ text: sourceText }]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  latinizedGreek: { type: "STRING" },
                  atticGreek: { type: "STRING" },
                  phonetic: { type: "STRING" },
                  translation: { type: "STRING" },
                  parsing: { type: "ARRAY", items: { type: "ARRAY", items: { type: "STRING" } } }
                },
                required: ["latinizedGreek", "atticGreek", "phonetic", "translation", "parsing"]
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
        toast("Empty response from Gemini — please try again");
        setLoading(false);
        return;
      }

      const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
      const parsed = JSON.parse(cleanedJson);

      setLatinizedGreek(parsed.latinizedGreek || "");
      setAtticGreek(parsed.atticGreek || "");
      setPhonetic(parsed.phonetic || "");
      setTranslation(parsed.translation || "");
      setParsing(formatParsingBySentence(parsed.parsing, parsed.atticGreek || sourceText));
      toast("Translated & parsed with Gemini");
    } catch (err) {
      toast("Request failed: " + (err?.message || "Network error"));
    } finally {
      setLoading(false);
    }
  }

  function handleNew() {
    setActiveId(null);
    setLastEdited("latinized");
    setLatinizedGreek("");
    setAtticGreek("");
    setPhonetic("");
    setTranslation("");
    setParsing("");
    toast("New entry ready");
  }

  function handleSave() {
    if (!latinizedGreek.trim() && !atticGreek.trim()) {
      toast("Nothing to save yet");
      return;
    }
    const now = new Date().toISOString();

    if (activeId && entries.some((e) => e.id === activeId)) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === activeId
            ? { ...e, latinizedGreek, atticGreek, phonetic, translation, parsing, updatedAt: now }
            : e
        )
      );
      toast("Updated entry");
    } else {
      const id = "entry-" + Date.now();
      setEntries((prev) => [
        { id, latinizedGreek, atticGreek, phonetic, translation, parsing, updatedAt: now },
        ...prev
      ]);
      setActiveId(id);
      toast("Saved to device");
    }
  }

  function handleLoad(entry) {
    setActiveId(entry.id);
    setLastEdited("latinized");
    setLatinizedGreek(entry.latinizedGreek || entry.inputText || "");
    setAtticGreek(entry.atticGreek || "");
    setPhonetic(entry.phonetic || "");
    setTranslation(entry.translation || "");
    setParsing(entry.parsing || "");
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

  const activeSource = resolveSource().field || lastEdited;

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
                Bidirectional Latinized &amp; Polytonic Attic Greek • Phonetics, Translation &amp; Parsing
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

        {/* Top Row: Two Bidirectional Editable Boxes */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 14,
            marginBottom: 14
          }}
        >
          {/* 1. Latinized Greek */}
          <section
            style={{
              backgroundColor: pal.card,
              border: "1px solid " + (activeSource === "latinized" ? pal.acc : pal.line),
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
              <span style={{ fontSize: 12, fontWeight: 700, color: pal.mut }}>LATINIZED GREEK</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 11, color: pal.mut }}>{latinizedGreek.length} chars</span>
                {latinizedGreek && (
                  <button
                    type="button"
                    onClick={() => {
                      setLatinizedGreek("");
                      setLastEdited("attic");
                    }}
                    style={{
                      padding: "4px 8px",
                      borderRadius: 8,
                      border: "1px solid " + pal.line,
                      backgroundColor: pal.sub,
                      color: pal.mut,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(latinizedGreek, "latinized")}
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
                  {copiedField === "latinized" ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
            <textarea
              value={latinizedGreek}
              spellCheck={false}
              onFocus={() => setLastEdited("latinized")}
              onInput={(e) => {
                setLastEdited("latinized");
                setLatinizedGreek(e.target.value);
              }}
              onChange={(e) => {
                setLastEdited("latinized");
                setLatinizedGreek(e.target.value);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleTranslate("latinized");
                }
              }}
              rows={5}
              placeholder="Type or paste Latinized Greek..."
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
          </section>

          {/* 2. Polytonic Attic Greek */}
          <section
            style={{
              backgroundColor: pal.card,
              border: "1px solid " + (activeSource === "attic" ? pal.acc : pal.line),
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
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 11, color: pal.mut }}>{atticGreek.length} chars</span>
                {atticGreek && (
                  <button
                    type="button"
                    onClick={() => {
                      setAtticGreek("");
                      setLastEdited("latinized");
                    }}
                    style={{
                      padding: "4px 8px",
                      borderRadius: 8,
                      border: "1px solid " + pal.line,
                      backgroundColor: pal.sub,
                      color: pal.mut,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    Clear
                  </button>
                )}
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
            </div>
            <textarea
              value={atticGreek}
              spellCheck={false}
              onFocus={() => setLastEdited("attic")}
              onInput={(e) => {
                setLastEdited("attic");
                setAtticGreek(e.target.value);
              }}
              onChange={(e) => {
                setLastEdited("attic");
                setAtticGreek(e.target.value);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleTranslate("attic");
                }
              }}
              rows={5}
              placeholder="Type or paste Ancient Greek..."
              style={{
                width: "100%",
                resize: "vertical",
                border: "none",
                outline: "none",
                backgroundColor: "transparent",
                color: pal.fg,
                fontSize: 20,
                lineHeight: 1.65,
                fontFamily: "Palatino, Georgia, serif"
              }}
            />
          </section>
        </div>

        {/* Action Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: pal.card,
            border: "1px solid " + pal.line,
            borderRadius: 14,
            padding: "10px 16px",
            marginBottom: 14
          }}
        >
          <span style={{ fontSize: 12, color: pal.mut }}>
            Source:{" "}
            <strong style={{ color: pal.fg }}>
              {activeSource === "attic" ? "Polytonic Attic Greek" : "Latinized Greek"}
            </strong>{" "}
            • Shortcut: ⌘ + Enter
          </span>
          <button
            type="button"
            onClick={() => handleTranslate()}
            disabled={loading}
            style={{
              padding: "10px 20px",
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

        {/* Middle Row: Phonetic Equivalent & English Translation */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 14,
            marginBottom: 14
          }}
        >
          {/* 3. English Phonetic Equivalent */}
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
                minHeight: 54,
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

          {/* 4. English Translation */}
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
                minHeight: 54,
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

        {/* Bottom Full-Width Card: Simple Parsing */}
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
              SIMPLE PARSING (WORD-BY-WORD)
            </span>
            <button
              type="button"
              onClick={() => handleCopy(parsing, "parsing")}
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
              {copiedField === "parsing" ? "Copied!" : "Copy"}
            </button>
          </div>
          <div
            style={{
              minHeight: 60,
              fontSize: 15,
              lineHeight: 1.75,
              color: pal.fg,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word"
            }}
          >
            {parsing || (
              <span style={{ color: pal.mut, fontSize: 14 }}>
                Compact word-by-word morphological parsing appears here...
              </span>
            )}
          </div>
        </section>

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
                      <strong
                        style={{
                          fontSize: 16,
                          fontFamily: "Palatino, Georgia, serif"
                        }}
                      >
                        {entry.atticGreek || entry.latinizedGreek}
                      </strong>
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
                    {entry.latinizedGreek && (
                      <div style={{ marginTop: 4, fontSize: 13, color: pal.fg }}>
                        {entry.latinizedGreek}
                      </div>
                    )}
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
