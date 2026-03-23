import { useEffect, useMemo, useState } from "react";

function normalizeQuizData(raw, fileBaseName) {
  const fallbackTitle = fileBaseName;
  const questions = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.questions)
      ? raw.questions
      : [];

  return {
    quizTitle: raw?.quizTitle || fallbackTitle,
    questions: questions.map((q, i) => ({
      ...q,
      id: q?.id != null ? String(q.id) : String(i),
    })),
  };
}

function parseFileBaseName(path) {
  const nameWithExt = path.split("/").pop() || path;
  return nameWithExt.replace(/\.json$/i, "");
}

function formatSetLabel(value) {
  return String(value || "")
    .replace(/\.json$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

function isQuizLike(raw) {
  return Array.isArray(raw) || !!(raw && Array.isArray(raw.questions));
}

const jsonModules = import.meta.glob("../question_sets/*.json", { eager: true, import: "default" });

const quizSets = Object.entries(jsonModules)
  .map(([path, raw]) => {
    if (!isQuizLike(raw)) return null;
    const fileBaseName = parseFileBaseName(path);
    return {
      key: fileBaseName,
      fileName: `${fileBaseName}.json`,
      ...normalizeQuizData(raw, fileBaseName),
    };
  })
  .filter(Boolean)
  .sort((a, b) => a.fileName.localeCompare(b.fileName, "cs"));

const COLOR_THEMES = [
  { key: "blue", label: "Modra" },
  { key: "red", label: "Cervena" },
  { key: "yellow", label: "Zluta" },
  { key: "green", label: "Zelena" },
  { key: "pink", label: "Ruzova" },
];
const COLOR_THEME_KEYS = COLOR_THEMES.map((themeOption) => themeOption.key);

function App() {
  const [page, setPage] = useState("sets");
  const [selectedSetKey, setSelectedSetKey] = useState(() => {
    const preferred = quizSets.find((s) => s.key === "otazky_od_gemini");
    return preferred?.key || quizSets[0]?.key || "";
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [draftById, setDraftById] = useState({});
  const [showOverview, setShowOverview] = useState(false);
  const [overviewSearch, setOverviewSearch] = useState("");
  const [overviewFilter, setOverviewFilter] = useState("all");
  const [showClearAnswersModal, setShowClearAnswersModal] = useState(false);
  const [setSearch, setSetSearch] = useState("");
  const [result, setResult] = useState("");
  const [resultTone, setResultTone] = useState("neutral");
  const [flaggedById, setFlaggedById] = useState({});
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [draggedSortIndex, setDraggedSortIndex] = useState(null);
  const [sortDragOverIndex, setSortDragOverIndex] = useState(null);
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem("theme_mode");
    if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [accentTheme, setAccentTheme] = useState(() => {
    const savedAccentTheme = localStorage.getItem("accent_theme");
    if (savedAccentTheme === "green2") return "green";
    if (savedAccentTheme && COLOR_THEME_KEYS.includes(savedAccentTheme)) return savedAccentTheme;
    return "blue";
  });

  const currentSet = useMemo(
    () => quizSets.find((set) => set.key === selectedSetKey) || quizSets[0] || null,
    [selectedSetKey]
  );

  const questions = currentSet?.questions || [];
  const question = questions[currentIndex] || null;

  const storageKey = useMemo(
    () => `quiz_answers_${selectedSetKey || "default"}`,
    [selectedSetKey]
  );
  const flaggedStorageKey = useMemo(
    () => `quiz_flagged_${selectedSetKey || "default"}`,
    [selectedSetKey]
  );

  useEffect(() => {
    setCurrentIndex(0);
    setDraftById({});
    setShowOverview(false);
    setOverviewSearch("");
    setOverviewFilter("all");
    setShowClearAnswersModal(false);
    setResult("");
    setResultTone("neutral");
    setSelectedLeft(null);
    setDraggedSortIndex(null);
    setSortDragOverIndex(null);
  }, [selectedSetKey]);

  useEffect(() => {
    setSelectedLeft(null);
    setResult("");
    setResultTone("neutral");
    setDraggedSortIndex(null);
    setSortDragOverIndex(null);
  }, [question?.id]);

  useEffect(() => {
    if (!questions.length) return;
    if (currentIndex > questions.length - 1) setCurrentIndex(questions.length - 1);
  }, [questions, currentIndex]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setAnswers(saved ? JSON.parse(saved) : {});
    } catch (err) {
      console.error("Chyba při načítání odpovědí z localStorage:", err);
      setAnswers({});
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch (err) {
      console.error("Chyba při ukládání odpovědí do localStorage:", err);
    }
  }, [answers, storageKey]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(flaggedStorageKey);
      setFlaggedById(saved ? JSON.parse(saved) : {});
    } catch (err) {
      console.error("Chyba při načítání označení z localStorage:", err);
      setFlaggedById({});
    }
  }, [flaggedStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(flaggedStorageKey, JSON.stringify(flaggedById));
    } catch (err) {
      console.error("Chyba při ukládání označení do localStorage:", err);
    }
  }, [flaggedById, flaggedStorageKey]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme_mode", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-accent", accentTheme);
    localStorage.setItem("accent_theme", accentTheme);
  }, [accentTheme]);

  const getDraftAnswerForQuestion = (q, currentSavedAnswer) => {
    if (!q) return null;
    if (draftById[q.id] !== undefined) return draftById[q.id];
    if (currentSavedAnswer?.isCorrect === false) {
      if (q.type === "sort" && Array.isArray(q.items)) return [...q.items];
      if (q.type === "match") return [];
      return null;
    }
    if (currentSavedAnswer?.answer !== undefined) return currentSavedAnswer.answer;
    if (q.type === "sort" && Array.isArray(q.items)) return [...q.items];
    if (q.type === "match") return [];
    return null;
  };

  const setDraftAnswer = (questionId, value) => {
    if (answers[questionId]?.isCorrect === true) return;
    setDraftById((prev) => ({ ...prev, [questionId]: value }));
    setResult("");
    setResultTone("neutral");
  };

  const statusFor = (q) => {
    const ans = answers[q.id];
    if (!ans) return "Nezodpovězeno";
    if (ans.isCorrect === true) return "Správně";
    if (ans.isCorrect === false) return "Špatně";
    return "Odpovězeno";
  };

  const statusClassFor = (q) => {
    const ans = answers[q.id];
    if (!ans) return "status-unanswered";
    if (ans.isCorrect === true) return "status-correct";
    if (ans.isCorrect === false) return "status-wrong";
    return "status-partial";
  };

  const isQuestionFlagged = (q) => Boolean(q && flaggedById[q.id]);
  const toggleQuestionFlag = (q) => {
    if (!q) return;
    setFlaggedById((prev) => {
      const next = { ...prev };
      if (next[q.id]) {
        delete next[q.id];
      } else {
        next[q.id] = true;
      }
      return next;
    });
  };

  const matchesOverviewFilter = (q) => {
    const ans = answers[q.id];
    const flagged = isQuestionFlagged(q);
    if (overviewFilter === "unanswered") return !ans;
    if (overviewFilter === "wrong") return ans?.isCorrect === false;
    if (overviewFilter === "correct") return ans?.isCorrect === true;
    if (overviewFilter === "flagged") return flagged;
    return true;
  };

  const normalizeMatchPairsForQuestion = (q, rawPairs) => {
    if (!q || q.type !== "match" || !Array.isArray(q.pairs) || !Array.isArray(rawPairs)) return [];

    const usedLeft = new Set();
    const usedRight = new Set();
    const normalized = [];

    const addPair = (leftIndex, rightIndex) => {
      if (!Number.isInteger(leftIndex) || !Number.isInteger(rightIndex)) return;
      if (leftIndex < 0 || rightIndex < 0) return;
      if (leftIndex >= q.pairs.length || rightIndex >= q.pairs.length) return;
      if (usedLeft.has(leftIndex) || usedRight.has(rightIndex)) return;
      usedLeft.add(leftIndex);
      usedRight.add(rightIndex);
      normalized.push({ leftIndex, rightIndex });
    };

    rawPairs.forEach((pair) => {
      if (!pair || typeof pair !== "object") return;
      if (Number.isInteger(pair.leftIndex) && Number.isInteger(pair.rightIndex)) {
        addPair(pair.leftIndex, pair.rightIndex);
        return;
      }
      if (typeof pair.left === "string" && typeof pair.right === "string") {
        const leftIndex = q.pairs.findIndex((p, idx) => p.left === pair.left && !usedLeft.has(idx));
        const rightIndex = q.pairs.findIndex((p, idx) => p.right === pair.right && !usedRight.has(idx));
        addPair(leftIndex, rightIndex);
      }
    });

    return normalized;
  };

  const getStatsFromAnswers = (storedAnswers, total) => {
    const values = Object.values(storedAnswers || {});
    const correct = values.filter((v) => v?.isCorrect === true).length;
    const wrong = values.filter((v) => v?.isCorrect === false).length;
    const answered = values.length;
    const percent = total ? Math.round((correct / total) * 100) : 0;
    return { correct, wrong, answered, total, percent };
  };

  const clearAllAnswers = () => {
    setAnswers({});
    setDraftById({});
    setResult("");
    localStorage.removeItem(storageKey);
    setShowClearAnswersModal(false);
  };

  const goToRandomQuestion = () => {
    const candidates = [];
    questions.forEach((q, i) => {
      const ans = answers[q.id];
      const isFlaggedQuestion = isQuestionFlagged(q);
      if (isFlaggedQuestion || !ans || ans.isCorrect === false) candidates.push(i);
    });
    if (!candidates.length) {
      setResult("Všechny otázky v této sadě jsou správně.");
      setResultTone("info");
      return;
    }
    const randomIndex = candidates[Math.floor(Math.random() * candidates.length)];
    setCurrentIndex(randomIndex);
    setResult("");
  };

  const resetAnswerForQuestion = (questionId) => {
    setAnswers((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setDraftById((prev) => {
      if (prev[questionId] === undefined) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setResult("");
    setResultTone("neutral");
  };

  const checkAnswer = () => {
    if (!question) return;
    const savedAnswer = answers[question.id];
    if (savedAnswer?.isCorrect === true) {
      setResult("Tato otázka je už správně zodpovězená a je uzamčená.");
      setResultTone("info");
      return;
    }
    const userAnswer = getDraftAnswerForQuestion(question, savedAnswer);

    if (userAnswer === null || userAnswer === undefined) {
      setResult("Vyber odpověď.");
      setResultTone("warning");
      return;
    }

    let isCorrect = false;
    let normalizedAnswer = userAnswer;

    if (question.type === "abcd") {
      normalizedAnswer = Number(userAnswer);
      isCorrect = normalizedAnswer === Number(question.correct);
    } else if (question.type === "sort") {
      if (!Array.isArray(userAnswer) || !Array.isArray(question.correctOrder)) {
        setResult("Otázka sort nemá validní formát.");
        setResultTone("warning");
        return;
      }
      isCorrect = JSON.stringify(userAnswer) === JSON.stringify(question.correctOrder);
    } else if (question.type === "match") {
      if (!Array.isArray(userAnswer) || !Array.isArray(question.pairs)) {
        setResult("Otázka match nemá validní formát.");
        setResultTone("warning");
        return;
      }
      normalizedAnswer = normalizeMatchPairsForQuestion(question, userAnswer);
      if (normalizedAnswer.length !== question.pairs.length) {
        isCorrect = false;
      } else {
        isCorrect = question.pairs.every((_, idx) =>
          normalizedAnswer.some((userPair) => userPair.leftIndex === idx && userPair.rightIndex === idx)
        );
      }
    } else {
      setResult(`Neznámý typ otázky: ${question.type}`);
      setResultTone("warning");
      return;
    }

    setAnswers((prev) => ({
      ...prev,
      [question.id]: {
        answer: normalizedAnswer,
        isCorrect,
      },
    }));
    setResult(isCorrect ? "Správně." : "Špatně, zkus to znovu.");
    setResultTone(isCorrect ? "success" : "error");
  };

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      const isSpace = event.code === "Space" || event.key === " " || event.key === "Spacebar";
      const isTopDigit = /^Digit[1-9]$/.test(event.code);
      if ((!isSpace && !isTopDigit) || event.repeat) return;
      if (page === "sets" || showOverview || showClearAnswersModal || !question) return;

      const target = event.target;
      const element = target instanceof HTMLElement ? target : null;
      if (!element) return;

      const tagName = element.tagName;
      const isTextInput =
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        element.isContentEditable ||
        (tagName === "INPUT" &&
          !["radio", "checkbox", "button", "submit", "reset", "range"].includes(
            String(element.getAttribute("type") || "text").toLowerCase()
          ));
      const isInteractiveControl = !!element.closest("button, a, [role='button']");
      if (isTextInput || isInteractiveControl) return;

      if (isTopDigit && question.type === "abcd") {
        if (answers[question.id]?.isCorrect === true) return;
        const optionIndex = Number(event.code.replace("Digit", "")) - 1;
        const optionCount = Array.isArray(question.options) ? question.options.length : 0;
        if (optionIndex >= 0 && optionIndex < optionCount) {
          event.preventDefault();
          setDraftAnswer(question.id, optionIndex);
        }
        return;
      }

      event.preventDefault();
      checkAnswer();
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [page, showOverview, showClearAnswersModal, question, answers, setDraftAnswer, checkAnswer]);

  const moveSortItem = (idx, direction) => {
    if (!question || question.type !== "sort") return;
    if (answers[question.id]?.isCorrect === true) return;
    const savedAnswer = answers[question.id];
    const current = getDraftAnswerForQuestion(question, savedAnswer);
    if (!Array.isArray(current)) return;

    const nextIndex = idx + direction;
    if (nextIndex < 0 || nextIndex >= current.length) return;

    const copy = [...current];
    const tmp = copy[idx];
    copy[idx] = copy[nextIndex];
    copy[nextIndex] = tmp;
    setDraftAnswer(question.id, copy);
  };

  const reorderSortItem = (fromIndex, toIndex) => {
    if (!question || question.type !== "sort") return;
    if (answers[question.id]?.isCorrect === true) return;
    if (fromIndex === toIndex || fromIndex == null || toIndex == null) return;

    const savedAnswer = answers[question.id];
    const current = getDraftAnswerForQuestion(question, savedAnswer);
    if (!Array.isArray(current)) return;
    if (toIndex < 0 || toIndex >= current.length || fromIndex < 0 || fromIndex >= current.length) return;

    const copy = [...current];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    setDraftAnswer(question.id, copy);
  };

  const getMatchPairs = () => {
    if (!question || question.type !== "match") return [];
    const savedAnswer = answers[question.id];
    const value = getDraftAnswerForQuestion(question, savedAnswer);
    return normalizeMatchPairsForQuestion(question, value);
  };

  const setMatchPairs = (pairs) => {
    if (!question || question.type !== "match") return;
    if (answers[question.id]?.isCorrect === true) return;
    setDraftAnswer(question.id, pairs);
  };

  const removeMatchByLeft = (leftIndex) => {
    const pairs = getMatchPairs();
    setMatchPairs(pairs.filter((p) => p.leftIndex !== leftIndex));
  };

  const removeMatchByRight = (rightIndex) => {
    const pairs = getMatchPairs();
    setMatchPairs(pairs.filter((p) => p.rightIndex !== rightIndex));
  };

  const getMatchRightForLeft = (leftIndex) => {
    const pairs = getMatchPairs();
    const rightIndex = pairs.find((p) => p.leftIndex === leftIndex)?.rightIndex;
    return Number.isInteger(rightIndex) ? question?.pairs?.[rightIndex]?.right || null : null;
  };

  const assignMatchPair = (leftIndex, rightIndex) => {
    const pairs = getMatchPairs().filter((p) => p.leftIndex !== leftIndex && p.rightIndex !== rightIndex);
    pairs.push({ leftIndex, rightIndex });
    setMatchPairs(pairs);
  };

  const getSetStats = (setKey, setQuestions) => {
    try {
      const key = `quiz_answers_${setKey}`;
      const parsed = JSON.parse(localStorage.getItem(key) || "{}");
      return getStatsFromAnswers(parsed, setQuestions.length);
    } catch {
      return getStatsFromAnswers({}, setQuestions.length);
    }
  };

  const getResumeIndex = (setQuestions, setKey) => {
    try {
      const key = `quiz_answers_${setKey}`;
      const parsed = JSON.parse(localStorage.getItem(key) || "{}");
      const firstOpen = setQuestions.findIndex((q) => !parsed[q.id] || parsed[q.id]?.isCorrect === false);
      return firstOpen >= 0 ? firstOpen : 0;
    } catch {
      return 0;
    }
  };

  const filteredSets = quizSets.filter((set) => {
    const q = setSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      set.fileName.toLowerCase().includes(q) ||
      String(set.quizTitle || "").toLowerCase().includes(q)
    );
  });

  if (!quizSets.length) {
    return (
      <div className="app">
        <h1>Piss Tester</h1>
        <p className="alert error">Nenalezena žádná sada otázek v JSON formátu.</p>
      </div>
    );
  }

  const currentStats = getStatsFromAnswers(answers, questions.length);
  const currentAccentLabel =
    COLOR_THEMES.find((themeOption) => themeOption.key === accentTheme)?.label || "Modra";
  const questionFlagged = isQuestionFlagged(question);
  const hasSavedAnswer = Boolean(question && answers[question.id] !== undefined);
  const hasDraftAnswer = Boolean(question && draftById[question.id] !== undefined);
  const canResetAnswer = hasSavedAnswer || hasDraftAnswer;

  return (
    <div className="app">
      <div className="ambientGlow" />
      <div className="headerBar">
        <div>
          <h1>Piss Tester</h1>
        </div>
        <div className="headerActions">
          <button
          className="themeIconButton"
          onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
          aria-label={theme === "dark" ? "Přepnout na světlý režim" : "Přepnout na tmavý režim"}
          title={theme === "dark" ? "Světlý režim" : "Tmavý režim"}
        >
          <svg viewBox="0 0 475.214 475.214" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M380.527,225.601c-15.869-90.982-107.531-133.972-191.74-110.984c-6.774,1.849-9.915,6.957-10.242,12.354 c-51.864,28.442-81.347,87.717-71.295,148.597c12.649,76.638,95.573,114.123,165.268,97.295 C336.358,357.44,392.399,293.671,380.527,225.601z M223.731,178.492c-0.868,2.265-0.916,4.712-0.307,7.063 c-2.011,54.029-0.516,108.141-0.374,162.241c-39.544-5.118-74.37-32.291-86.376-73.529 c-17.43-59.849,28.955-120.155,85.935-133.134c1.3-0.295,2.407-0.752,3.43-1.285C224.986,152.727,224.288,165.609,223.731,178.492 z M251.806,138.519c12.756,1.569,24.988,4.986,36.312,10.136c-12.868,4.087-25.562,8.638-37.953,13.949 C250.622,154.57,251.135,146.542,251.806,138.519z M248.906,191.294c19.956-9.689,40.938-16.651,62.266-22.826 c1.752-0.502,3.179-1.29,4.397-2.219c8.003,6.982,15.066,15.204,20.937,24.618c-28.675,10.521-58.062,17.829-88.153,22.79 C248.479,206.198,248.672,198.743,248.906,191.294z M270.578,343.231c-7.251,2.423-14.573,3.997-21.86,4.835 c-0.015-4.987-0.056-9.969-0.086-14.955c20.596-3.564,41.142-7.408,61.712-11.12C298.091,331.339,284.345,338.637,270.578,343.231 z M337.729,293.498c-2.224-0.985-4.813-1.401-7.713-0.914c-27.243,4.606-54.386,9.821-81.599,14.625 c-0.065-6.668-0.132-13.33-0.192-19.997c34.672-4.992,68.715-12.457,102.493-21.622 C348.038,275.491,343.6,284.876,337.729,293.498z M248.043,261.558c-0.031-7.353,0-14.7,0.025-22.049 c34.058-5.189,67.227-13.218,99.482-25.45c1.487,4.225,2.849,8.556,3.93,13.116c0.884,3.737,1.392,7.424,1.717,11.09 C318.586,248.01,283.639,256.343,248.043,261.558z" />
            <path d="M252.105,57.535V14.026c0-18.702-29.003-18.702-29.003,0v43.509C223.102,76.242,252.105,76.242,252.105,57.535z" />
            <path d="M379.836,108.401c9.309-10.862,18.535-21.79,26.924-33.393c4.642-6.423,1.127-16.143-5.205-19.845 c-7.317-4.291-15.219-1.188-19.84,5.205c-6.937,9.598-14.69,18.545-22.384,27.522c-5.139,5.997-5.91,14.604,0,20.51 C364.592,113.662,374.688,114.408,379.836,108.401z" />
            <path d="M455.143,233.02h-34.805c-18.707,0-18.707,29.005,0,29.005h34.805C473.855,262.024,473.855,233.02,455.143,233.02z" />
            <path d="M394.339,373.593c-13.151-13.334-33.656,7.186-20.505,20.51c11.588,11.751,21.779,24.694,31.9,37.71 c4.864,6.251,15.447,5.067,20.51,0c6.108-6.109,4.85-14.279,0-20.511C416.123,398.292,405.927,385.344,394.339,373.593z" />
            <path d="M224.554,418.655c0,14.04-0.028,28.076-1.452,42.056c-0.805,7.876,7.203,14.503,14.502,14.503 c8.514,0,13.698-6.643,14.501-14.503c1.427-13.979,1.446-28.016,1.452-42.056C253.562,399.953,224.554,399.953,224.554,418.655z" />
            <path d="M114.228,382.297c-8.47,9.882-16.94,19.759-26.103,29.005c-13.175,13.295,7.333,33.81,20.507,20.511 c9.163-9.247,17.638-19.129,26.104-29.006c5.144-5.997,5.908-14.604,0-20.51C129.469,377.031,119.377,376.29,114.228,382.297z" />
            <path d="M66.472,235.924H20.064c-18.705,0-18.705,29.001,0,29.001h46.407C85.177,264.925,85.177,235.924,66.472,235.924z" />
            <path d="M96.861,139.671c16.627,8.465,31.313-16.559,14.637-25.044c-12.969-6.601-25.189-14.33-36.221-23.836 c-14.094-12.142-34.706,8.282-20.51,20.505C67.683,122.426,81.66,131.942,96.861,139.671z" />
          </svg>
        </button>
        <button
          className="themeIconButton"
          onClick={() =>
            setAccentTheme((prev) => {
              const currentIndex = COLOR_THEME_KEYS.indexOf(prev);
              const nextIndex = (currentIndex + 1) % COLOR_THEME_KEYS.length;
              return COLOR_THEME_KEYS[nextIndex];
            })
          }
          aria-label={`Zmenit barevne tema. Aktualne ${currentAccentLabel}.`}
          title={`Barevne tema: ${currentAccentLabel}`}
        >
          <svg
            fill="currentColor"
            version="1.1"
            viewBox="0 0 471.406 471.406"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <g>
              <g>
                <path d="M395.836,7.875c-1.69-1.175-3.747-2.087-6.25-2.574C259.011-20.346,112.638,49.52,43.442,161.842 C10.522,215.28,2.984,280.562,27.386,338.746c13.809,32.931,37.219,64.089,64.945,86.585 c40.04,32.488,92.355,42.944,142.439,45.442c50.051,2.504,106-1.163,146.726-34.337c22.562-18.378,36.455-42.666,44.011-70.574 c8.938-33.021-5.321-68.375-17.062-98.64c-11.446-29.487-23.918-59.628-7.749-89.537c12.893-23.841,31.966-43.902,45.854-67.167 C477.135,59.285,444.28,24.8,395.836,7.875z M424.456,79.231c-5.195,19.324-21.632,37.049-33.235,52.816 c-29.346,39.873-39.034,73.474-23.182,121.948c18.062,55.207,46.134,107.506-5.22,154.837 c-37.719,34.77-102.854,30.499-150.034,28.178c-1.663-0.081-3.146,0.106-4.55,0.401c-32.877-10.207-70.373-17.869-97.642-39.994 c-24.664-20.018-44.546-49.738-55.71-79.257C35.419,266.685,49.76,212.957,78.75,168.41 C139.48,75.103,270.4,16.137,380.104,37.363c1.031,0.581,2.158,1.092,3.397,1.498C402.854,45.193,431.25,53.945,424.456,79.231z" />
                <path d="M280.8,298.016c-19.946,4.032-35.317,20.916-45.895,37.161c-1.356,2.087-2.125,4.148-2.422,6.139 c-0.696,1.188-1.31,2.488-1.721,4.017c-3.87,14.346-4.207,32.118,8.343,42.519c31.646,26.212,78.48-4.327,91.495-36.014 c5.962-14.527,2.016-31.315-8.241-42.716C311.948,297.544,295.333,295.07,280.8,298.016z M301.035,342.479 c-0.264,0.508-0.944,2.062-1.086,2.331c-0.696,1.289-1.523,2.503-2.352,3.722c-0.203,0.295-0.289,0.437-0.416,0.635 c-0.157,0.138-0.457,0.442-1.127,1.209c-1.138,1.305-2.387,2.514-3.637,3.722c-4.077,3.956-8.876,7.074-13.837,9.852 c-0.706,0.071-1.392,0.102-2.128,0.264c-4.854,1.103-6.418,1.422-11.604,1.438c-0.781-0.011-1.563-0.062-2.346-0.122 c-0.193-0.035-0.346-0.066-0.63-0.117c-0.33-0.081-0.655-0.192-0.979-0.279c-0.127-0.076-0.762-0.324-1.336-0.584 c-0.066-0.213-0.117-0.421-0.173-0.634c0.386,1.111-0.152-3.083-0.121-3.936c0.065-1.519,0.548-3.312,1.381-6.403 c0.178-0.646,0.218-1.25,0.314-1.869c0.229-0.31,0.493-0.554,0.711-0.889c3.788-5.819,8.049-10.938,13.224-15.604 c1.376-1.239,3.433-2.661,6.185-4.281c0.925-0.548,1.904-1,2.874-1.467c-0.081,0.111,2.25-0.818,2.549-0.909 c0.844-0.265,1.712-0.432,2.57-0.614c0.589-0.097,1.574-0.254,1.965-0.27c0.858-0.051,1.717,0.01,2.569,0.056 c0.447,0.046,0.93,0.102,1.219,0.173c0.62,0.132,1.214,0.355,1.818,0.554c0.457,0.188,1.046,0.437,1.355,0.609 c0.249,0.142,0.69,0.437,1.082,0.7c0.456,0.422,0.924,0.833,1.36,1.275c0.016,0.01,0.016,0.01,0.021,0.02 c0.37,0.574,0.751,1.148,1.092,1.742c0.04,0.081,0.051,0.086,0.086,0.147c0.178,0.503,0.279,1.03,0.406,1.549 c-0.203-0.417,0.041,1.919,0.127,3.656C301.995,338.31,301.452,340.843,301.035,342.479z" />
                <path d="M123.697,294.735c-5.248,0.208-9.843,3.144-12.111,7.53c-4.108,0.686-8.163,1.808-11.948,3.174 c-6.98,2.524-11.606,9.171-9.516,16.758c1.607,5.829,7.754,10.567,13.908,10.104c1.409,4.743,3.136,9.39,5.482,13.731 c3.166,5.875,8.272,11.253,14.896,13.04c9.308,2.504,17.514-2.631,22.095-10.166c3.734-0.736,7.172-2.991,9.401-6.424 c7.582-11.68,11.649-25.791,2.194-37.612C150.283,295.116,135.11,294.288,123.697,294.735z" />
                <path d="M110.479,260.357c1.638,3.438,4.674,6.21,8.549,7.521c13.198,4.453,27.875,4.896,36.98-7.186 c7.525-9.988,4.57-24.893,1.31-35.838c-1.503-5.035-5.479-8.757-10.295-9.864c-1.673-3.808-3.771-7.467-6.03-10.795 c-4.177-6.137-11.763-8.971-18.596-5.071c-5.253,2.996-8.32,10.125-6.345,15.975c-4.248,2.537-8.318,5.365-11.949,8.709 c-4.903,4.524-8.856,10.804-8.937,17.659C95.035,251.101,102.04,257.783,110.479,260.357z" />
                <path d="M210.244,153.456c1.033-4.842,1.736-9.745,1.757-14.686c0.025-6.673-1.881-13.843-6.843-18.575 c-6.975-6.65-16.635-6.073-24.268-1.643c-3.631-1.142-7.726-0.805-11.326,1.145c-12.246,6.629-22.566,17.077-19.921,31.979 c2.186,12.31,15.117,20.299,25.354,25.359c4.707,2.331,10.146,1.95,14.238-0.82c3.931,1.366,8.033,2.323,12.012,2.933 c7.335,1.122,14.579-2.506,16.374-10.167C219.006,163.089,215.875,155.992,210.244,153.456z" />
                <path d="M268.42,115.074c1.254,7.317,6.987,13.042,14.822,12.319c6.022-0.551,11.766-5.771,12.391-11.913 c4.92-0.551,9.795-1.435,14.487-2.979c6.337-2.087,12.538-6.167,15.452-12.373c4.104-8.719,0.503-17.699-6.113-23.539 c-0.066-3.806-1.687-7.587-4.667-10.385c-10.161-9.521-23.339-16.006-36.633-8.782c-10.983,5.969-14.472,20.764-16.036,32.077 c-0.721,5.205,1.361,10.245,5.286,13.246C267.349,106.911,267.739,111.108,268.42,115.074z" />
              </g>
            </g>
          </svg>
        </button>
        </div>
      </div>

      {page === "sets" ? (
        <div className="setsPage">
          <div className="card heroCard">
            <h2>Dostupné sady otázek</h2>
            <p className="setTitle">
              Vyber si sadu a pokračuj tam, kde jsi naposledy skončil.
            </p>
            <input
              type="text"
              className="overviewSearch"
              placeholder="Hledat sadu podle názvu..."
              value={setSearch}
              onChange={(e) => setSetSearch(e.target.value)}
            />
            <div className="setGrid">
              {filteredSets.map((set) => {
                const stats = getSetStats(set.key, set.questions);
                return (
                  <div key={set.key} className="setCard">
                    <h3>{formatSetLabel(set.quizTitle || set.fileName)}</h3>
                    <p className="setNumbers">
                      Otázek: <strong>{set.questions.length}</strong>
                    </p>
                    <p className="setNumbers">
                      Splněno: <strong>{stats.correct}</strong> | Špatně: <strong>{stats.wrong}</strong>
                    </p>
                    <div className="progressTrack">
                      <div className="progressFill" style={{ width: `${stats.percent}%` }} />
                    </div>
                    <p className="setNumbers">Úspěšnost: {stats.percent}%</p>
                    <button
                      onClick={() => {
                        setSelectedSetKey(set.key);
                        setCurrentIndex(getResumeIndex(set.questions, set.key));
                        setPage("quiz");
                      }}
                    >
                      Otevřít sadu
                    </button>
                  </div>
                );
              })}
              {filteredSets.length === 0 ? (
                <p className="overviewEmpty">Žádná sada neodpovídá filtru.</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="setSelectorWrap">
            <span className="setMeta">
              Aktuální sada: "{formatSetLabel(currentSet?.quizTitle || currentSet?.fileName)}"
            </span>
            <span className="statsPill correct">Správně: {currentStats.correct}</span>
            <span className="statsPill wrong">Špatně: {currentStats.wrong}</span>
            <span className="statsPill neutral">Celkem: {currentStats.total}</span>
          </div>

          <div className="toolbar">
            <button onClick={() => setShowOverview((v) => !v)}>
              {showOverview ? "Zpět k otázce" : "Přehled otázek"}
            </button>
            <button onClick={() => setPage("sets")} className="secondary">
              Zpět na sady
            </button>
          </div>

          {showOverview ? (
            <div className="card">
              <div className="overviewHeader">
                <h2>Přehled otázek</h2>
                <div className="overviewHeaderActions">
                  <select
                    className="overviewFilterSelect"
                    value={overviewFilter}
                    onChange={(e) => setOverviewFilter(e.target.value)}
                    aria-label="Filtr otázek"
                  >
                    <option value="all">Všechny otázky</option>
                    <option value="unanswered">Nezodpovězené</option>
                    <option value="wrong">Pouze špatně</option>
                    <option value="flagged">Pouze označené (!)</option>
                    <option value="correct">Pouze správně</option>
                  </select>
                  <button onClick={() => setShowClearAnswersModal(true)} className="danger">
                    Vymazat odpovědi
                  </button>
                </div>
              </div>
              <input
                type="text"
                className="overviewSearch"
                placeholder="Hledat otázku (text nebo číslo)..."
                value={overviewSearch}
                onChange={(e) => setOverviewSearch(e.target.value)}
              />
                <div className="overview">
                  {questions
                    .map((q, i) => ({ q, i }))
                    .filter(({ q, i }) => {
                      const query = overviewSearch.trim().toLowerCase();
                    if (!matchesOverviewFilter(q)) return false;
                    if (!query) return true;
                    const text = String(q.text || "").toLowerCase();
                    return text.includes(query) || String(i + 1).includes(query);
                  })
                  .map(({ q, i }) => {
                    const flagged = isQuestionFlagged(q);
                    return (
                      <button
                        key={q.id}
                        className={`overviewItem ${statusClassFor(q)}`}
                        onClick={() => {
                          setCurrentIndex(i);
                          setShowOverview(false);
                        }}
                      >
                        <strong>
                          {i + 1}. {String(q.text || "").slice(0, 70)}
                          {String(q.text || "").length > 70 ? "..." : ""}
                        </strong>
                        <div className="overviewItemMeta">
                          <span>{statusFor(q)}</span>
                          {flagged ? (
                            <span className="overviewFlagBadge" aria-label="Označená otázka">
                              !
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : (
            <>
              {question ? (
                <div className="card questionCard">
                  <div className="questionHeader">
                    <h2>{question.text}</h2>
                    <button
                      type="button"
                      className={`flagButton ${questionFlagged ? "active" : ""}`}
                      onClick={() => toggleQuestionFlag(question)}
                      aria-pressed={questionFlagged}
                      title={
                        questionFlagged
                          ? "Odebrat označení (!)"
                          : "Označit otázku pro opakování (!)"
                      }
                    >
                      !
                    </button>
                  </div>
                  {(() => {
                    const questionLocked = answers[question.id]?.isCorrect === true;
                    return (
                      <>

                  {question.type === "abcd" ? (
                    <div className="options">
                      {question.options?.map((option, index) => {
                        const savedAnswer = answers[question.id];
                        const currentDraft = getDraftAnswerForQuestion(question, savedAnswer);
                        const isLocked = savedAnswer?.isCorrect === true;
                        const checked =
                          currentDraft !== null &&
                          currentDraft !== undefined &&
                          String(currentDraft) === String(index);
                        const showCorrectResult = savedAnswer?.isCorrect === true;
                        const correct = showCorrectResult && index === Number(question.correct);
                        const selected = checked && !correct;
                        const wrong = resultTone === "error" && checked;
                        const optionCode = String.fromCharCode(65 + (index % 26));
                        return (
                          <label
                            key={`${question.id}-${index}`}
                            className={`option ${correct ? "correct" : ""} ${selected ? "selected" : ""} ${wrong ? "wrong" : ""} ${isLocked ? "locked" : ""}`}
                          >
                            <input
                              type="radio"
                              name={`q-${question.id}`}
                              value={index}
                              checked={checked}
                              onChange={() => setDraftAnswer(question.id, index)}
                              className="optionInput"
                              disabled={isLocked}
                            />
                            <span className={`optionCode ${checked ? "is-selected" : ""}`} aria-hidden="true">
                              {optionCode}
                            </span>
                            <span className="optionText">{option}</span>
                            <span className={`optionState ${correct ? "good" : ""} ${wrong ? "wrong" : ""}`} aria-hidden="true">
                              {correct ? "✓" : wrong ? "!" : ""}
                            </span>
                            {correct ? <span className="optionBadge good">Správně</span> : null}
                            {wrong ? <span className="optionBadge bad">Špatně</span> : null}
                          </label>
                        );
                      })}
                    </div>
                  ) : null}

                  {question.type === "sort" ? (
                    <div className="sortList">
                      {(Array.isArray(getDraftAnswerForQuestion(question, answers[question.id]))
                        ? getDraftAnswerForQuestion(question, answers[question.id])
                        : []
                      ).map((item, idx, arr) => (
                        <div
                          key={`${question.id}-sort-${idx}`}
                          className={`sortItem ${draggedSortIndex === idx ? "dragging" : ""} ${sortDragOverIndex === idx ? "dragOver" : ""}`}
                          draggable={!questionLocked}
                          onDragStart={(e) => {
                            if (questionLocked) return;
                            setDraggedSortIndex(idx);
                            setSortDragOverIndex(idx);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", String(idx));
                          }}
                          onDragOver={(e) => {
                            if (questionLocked || draggedSortIndex == null) return;
                            e.preventDefault();
                            if (sortDragOverIndex !== idx) setSortDragOverIndex(idx);
                          }}
                          onDrop={(e) => {
                            if (questionLocked || draggedSortIndex == null) return;
                            e.preventDefault();
                            reorderSortItem(draggedSortIndex, idx);
                            setDraggedSortIndex(null);
                            setSortDragOverIndex(null);
                          }}
                          onDragEnd={() => {
                            setDraggedSortIndex(null);
                            setSortDragOverIndex(null);
                          }}
                        >
                          <span>{item}</span>
                          <div className="sortButtons">
                            <button type="button" onClick={() => moveSortItem(idx, -1)} disabled={idx === 0 || questionLocked} aria-label="Nahoru" title="Nahoru">
                              <span aria-hidden="true">↑</span>
                              <span className="srOnly">Nahoru</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSortItem(idx, 1)}
                              disabled={idx === arr.length - 1 || questionLocked}
                              aria-label="Dolů"
                              title="Dolů"
                            >
                              <span aria-hidden="true">↓</span>
                              <span className="srOnly">Dolů</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {question.type === "match" ? (
                    <div className="matchWrap">
                      <div className="matchColumn">
                        <h3>Levá strana</h3>
                        {question.pairs?.map((pair, idx) => {
                          const matchPairs = getMatchPairs();
                          const hasPair = matchPairs.some((p) => p.leftIndex === idx);
                          const active = selectedLeft === idx;
                          const pairedRight = getMatchRightForLeft(idx);
                          return (
                            <button
                              key={`${question.id}-left-${idx}`}
                              type="button"
                              className={`matchItem ${hasPair ? "paired" : ""} ${active ? "active" : ""}`}
                              disabled={questionLocked}
                              onClick={() => {
                                if (questionLocked) return;
                                if (active) {
                                  setSelectedLeft(null);
                                  return;
                                }
                                setSelectedLeft(idx);
                              }}
                            >
                              <span>{pair.left}</span>
                              {pairedRight ? <small className="matchHint">{"->"}{pairedRight}</small> : null}
                            </button>
                          );
                        })}
                      </div>

                      <div className="matchColumn">
                        <h3>Pravá strana</h3>
                        {question.pairs?.map((pair, idx) => {
                          const matchPairs = getMatchPairs();
                          const hasPair = matchPairs.some((p) => p.rightIndex === idx);
                          return (
                            <button
                              key={`${question.id}-right-${idx}`}
                              type="button"
                              className={`matchItem ${hasPair ? "paired" : ""}`}
                              disabled={questionLocked}
                              onClick={() => {
                                if (questionLocked) return;
                                if (selectedLeft !== null) {
                                  assignMatchPair(selectedLeft, idx);
                                  setSelectedLeft(null);
                                  return;
                                }
                                if (hasPair) {
                                  removeMatchByRight(idx);
                                }
                              }}
                            >
                              {pair.right}
                            </button>
                          );
                        })}
                      </div>
                      <p className="matchHelp">
                        {selectedLeft !== null
                          ? `Vybráno: ${question.pairs[selectedLeft]?.left || ""}. Klikni na položku vpravo pro přiřazení.`
                          : "Klikni vlevo pro výběr položky. Klik na spárovanou položku vpravo zruší přiřazení."}
                      </p>
                    </div>
                  ) : null}

                  {!["abcd", "sort", "match"].includes(question.type) ? (
                    <p className="alert warn">Neznámý typ otázky: {question.type}</p>
                  ) : null}

                  {question.type === "match" ? (
                    <div className="pairedList">
                      <strong>Přiřazené páry:</strong>
                      {getMatchPairs().length ? (
                        getMatchPairs().map((p, idx) => (
                          <div key={`${question.id}-pair-${idx}`} className="pairedRow">
                            <span>{question.pairs?.[p.leftIndex]?.left || ""}</span>
                            <span className="arrow">-&gt;</span>
                            <span>{question.pairs?.[p.rightIndex]?.right || ""}</span>
                            {!questionLocked ? (
                              <button type="button" className="pairRemoveButton" onClick={() => removeMatchByLeft(p.leftIndex)}>
                                Zrušit
                              </button>
                            ) : null}
                          </div>
                        ))
                      ) : (
                        <p>Zatím nejsou přiřazeny žádné páry.</p>
                      )}
                    </div>
                  ) : null}

                  <div className="actions">
                    {result ? <p className={`result ${resultTone}`}>{result}</p> : null}
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => resetAnswerForQuestion(question.id)}
                      disabled={!canResetAnswer}
                    >
                      Resetovat odpověď
                    </button>
                    <button
                      type="button"
                      className="primaryButton"
                      onClick={checkAnswer}
                      disabled={answers[question.id]?.isCorrect === true}
                    >
                      {answers[question.id]?.isCorrect === true ? "Správně zodpovězeno" : "Zkontrolovat"}
                    </button>
                  </div>
                      </>
                    );
                  })()}
                </div>
              ) : null}

              <div className="footerNav">
                <button onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))} disabled={currentIndex === 0}>
                  Předchozí
                </button>
                <span className="questionCounter">
                  {questions.length ? currentIndex + 1 : 0} / {questions.length}
                </span>
                <div className="footerNavRight">
                  <button onClick={goToRandomQuestion}>Náhodná otázka</button>
                  <button
                    onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                    disabled={currentIndex >= questions.length - 1}
                  >
                    Další
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
      {showClearAnswersModal ? (
        <div className="modalBackdrop" role="presentation" onClick={() => setShowClearAnswersModal(false)}>
          <div
            className="modalCard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-answers-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="clear-answers-title">Opravdu vymazat odpovědi?</h3>
            <p>Tato akce smaže všechny uložené odpovědi pro aktuální sadu.</p>
            <div className="modalActions">
              <button onClick={clearAllAnswers} className="danger">
                Vymazat odpovědi
              </button>
              <button onClick={() => setShowClearAnswersModal(false)} className="secondary">
                Zrušit
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;

