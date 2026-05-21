"use client";

import { useState } from "react";
import Capture from "../components/Capture";

type ModelKey = "g31lite" | "g3flash" | "g25flash";

type ModelResult = {
  model: ModelKey;
  label: string;
  age: number | null;
  description: string;
  confidence: string | null;
  raw: string;
  latencyMs: number;
  error?: string;
};

type EvaluateResponse = {
  submissionId: string | null;
  results: Partial<Record<ModelKey, ModelResult>>;
};

type Phase = "capture" | "evaluating" | "results" | "thanks";

const MODEL_ORDER: ModelKey[] = ["g31lite", "g3flash", "g25flash"];

const MODEL_THEME: Record<ModelKey, { ring: string; bg: string; tag: string }> = {
  g31lite: {
    ring: "ring-violet-400/40",
    bg: "bg-gradient-to-br from-violet-500/10 to-fuchsia-500/5",
    tag: "text-violet-300",
  },
  g3flash: {
    ring: "ring-emerald-400/40",
    bg: "bg-gradient-to-br from-emerald-500/10 to-teal-500/5",
    tag: "text-emerald-300",
  },
  g25flash: {
    ring: "ring-sky-400/40",
    bg: "bg-gradient-to-br from-sky-500/10 to-indigo-500/5",
    tag: "text-sky-300",
  },
};

export default function Home() {
  const [phase, setPhase] = useState<Phase>("capture");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [evalData, setEvalData] = useState<EvaluateResponse | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [realAge, setRealAge] = useState<string>("");
  const [comment, setComment] = useState<string>("");
  const [ratings, setRatings] = useState<Record<ModelKey, number>>({
    g31lite: 0,
    g3flash: 0,
    g25flash: 0,
  });
  const [submitting, setSubmitting] = useState(false);

  async function handleCapture(dataUrl: string) {
    setImageDataUrl(dataUrl);
    setPhase("evaluating");
    setEvalError(null);
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Eval failed (${res.status})`);
      }
      const data: EvaluateResponse = await res.json();
      setEvalData(data);
      setPhase("results");
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : "Unknown error");
      setPhase("capture");
    }
  }

  async function submitRating() {
    if (!evalData?.submissionId) return;
    setSubmitting(true);
    try {
      await fetch("/api/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: evalData.submissionId,
          realAge: realAge.trim() === "" ? null : Number(realAge),
          comment: comment.trim() || null,
          ratings: {
            g31lite: ratings.g31lite || null,
            g3flash: ratings.g3flash || null,
            g25flash: ratings.g25flash || null,
          },
        }),
      });
      setPhase("thanks");
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setPhase("capture");
    setImageDataUrl(null);
    setEvalData(null);
    setEvalError(null);
    setRealAge("");
    setComment("");
    setRatings({ g31lite: 0, g3flash: 0, g25flash: 0 });
  }

  return (
    <main className="flex-1 px-4 py-8 sm:py-12 max-w-5xl mx-auto w-full">
      <header className="text-center mb-8 sm:mb-12">
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
          Face <span className="text-emerald-400">Jury</span>
        </h1>
        <p className="text-neutral-400 mt-2 text-sm sm:text-base">
          Three Gemini variants guess your age. You judge them back.
        </p>
      </header>

      {phase === "capture" && (
        <>
          <Capture onCapture={handleCapture} />
          {evalError && (
            <p className="mt-4 text-center text-red-400 text-sm">{evalError}</p>
          )}
        </>
      )}

      {phase === "evaluating" && imageDataUrl && (
        <div className="flex flex-col items-center gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageDataUrl}
            alt="Captured"
            className="rounded-2xl max-w-xs border border-neutral-800 scale-x-[-1]"
          />
          <div className="flex items-center gap-3 text-neutral-300">
            <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            <p>Three AIs are sizing you up…</p>
          </div>
        </div>
      )}

      {phase === "results" && evalData && imageDataUrl && (
        <div className="flex flex-col gap-8">
          <div className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageDataUrl}
              alt="Captured"
              className="rounded-2xl max-w-[200px] border border-neutral-800 scale-x-[-1]"
            />
          </div>

          <div className={`grid gap-4 ${Object.keys(evalData.results).length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {MODEL_ORDER.map((key) => {
              const r = evalData.results[key];
              if (!r) return null;
              const theme = MODEL_THEME[key];
              return (
                <div
                  key={key}
                  className={`rounded-2xl p-5 ring-1 ${theme.ring} ${theme.bg} flex flex-col gap-3`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className={`text-xs font-medium uppercase tracking-wider ${theme.tag}`}>
                      {r.label}
                    </span>
                    <span className="text-xs text-neutral-500">{r.latencyMs}ms</span>
                  </div>

                  {r.error ? (
                    <p className="text-red-400 text-sm">⚠ {r.error}</p>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold">
                          {r.age != null ? r.age : "—"}
                        </span>
                        <span className="text-sm text-neutral-400">years</span>
                        {r.confidence && (
                          <span className="ml-auto text-xs text-neutral-500">
                            {r.confidence} confidence
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {r.description || "(no description)"}
                      </p>
                    </>
                  )}

                  <div className="mt-auto pt-2">
                    <p className="text-xs text-neutral-500 mb-1">How accurate was this?</p>
                    <StarRow
                      value={ratings[key]}
                      onChange={(v) => setRatings((p) => ({ ...p, [key]: v }))}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-neutral-800 p-5 flex flex-col gap-4 bg-neutral-900/40">
            <h2 className="font-semibold text-lg">The truth, please</h2>
            <div className="flex flex-col sm:flex-row gap-4">
              <label className="flex flex-col gap-1 flex-1">
                <span className="text-xs text-neutral-400 uppercase tracking-wider">
                  Your real age
                </span>
                <input
                  type="number"
                  min={0}
                  max={130}
                  value={realAge}
                  onChange={(e) => setRealAge(e.target.value)}
                  placeholder="—"
                  className="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-neutral-400 uppercase tracking-wider">
                Comment (optional)
              </span>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Which model nailed it? Which one was wildly off?"
                rows={3}
                className="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400/50 resize-none"
              />
            </label>
            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                onClick={submitRating}
                disabled={submitting}
                className="bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-medium px-5 py-2 rounded-lg disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? "Saving…" : "Submit verdict"}
              </button>
              <button
                type="button"
                onClick={reset}
                className="border border-neutral-700 hover:bg-neutral-800 px-5 py-2 rounded-lg"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "thanks" && (
        <div className="flex flex-col items-center gap-4 py-10">
          <h2 className="text-2xl font-semibold">Verdict recorded.</h2>
          <p className="text-neutral-400 text-center max-w-md">
            Thanks for judging the judges. Want another round?
          </p>
          <button
            type="button"
            onClick={reset}
            className="bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-medium px-5 py-2 rounded-lg"
          >
            Go again
          </button>
        </div>
      )}

      <footer className="mt-16 text-center text-xs text-neutral-600">
        Photos are not stored. Only the AI outputs and your ratings are saved.
      </footer>
    </main>
  );
}

function StarRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`text-2xl leading-none transition-colors ${
            n <= value ? "text-amber-400" : "text-neutral-600 hover:text-neutral-400"
          }`}
          aria-label={`Rate ${n} stars`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
