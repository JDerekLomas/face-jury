"use client";

import Link from "next/link";
import { useState } from "react";
import Capture from "../components/Capture";

type ModelKey = "g31lite" | "g3flash" | "g25flash";

type Facets = {
  skin: string;
  eyes: string;
  forehead: string;
  midface: string;
  hair: string;
  other: string;
};

type ModelResult = {
  model: ModelKey;
  label: string;
  age: number | null;
  ageRange: [number, number] | null;
  description: string;
  confidence: string | null;
  facets: Facets | null;
  raw: string;
  latencyMs: number;
  error?: string;
};

const FACET_ORDER: Array<[keyof Facets, string]> = [
  ["skin", "SKIN"],
  ["eyes", "EYES"],
  ["forehead", "FOREHEAD"],
  ["midface", "MIDFACE"],
  ["hair", "HAIR"],
  ["other", "OTHER"],
];

type EvaluateResponse = {
  submissionId: string | null;
  results: Partial<Record<ModelKey, ModelResult>>;
};

type Phase = "capture" | "evaluating" | "results" | "thanks";

const MODEL_ORDER: ModelKey[] = ["g31lite", "g3flash", "g25flash"];

const MODEL_THEME: Record<ModelKey, { accent: string; border: string; tag: string; code: string }> = {
  g31lite: {
    accent: "text-violet-300",
    border: "border-violet-400/30",
    tag: "bg-violet-400/10 text-violet-200",
    code: "0x01",
  },
  g3flash: {
    accent: "text-emerald-300",
    border: "border-emerald-400/30",
    tag: "bg-emerald-400/10 text-emerald-200",
    code: "0x02",
  },
  g25flash: {
    accent: "text-sky-300",
    border: "border-sky-400/30",
    tag: "bg-sky-400/10 text-sky-200",
    code: "0x03",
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
  const [expanded, setExpanded] = useState<Partial<Record<ModelKey, boolean>>>({});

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
    <main className="flex-1 px-4 py-6 sm:py-10 max-w-5xl mx-auto w-full font-sans">
      <header className="mb-8 sm:mb-12">
        <div className="font-mono text-[10px] sm:text-xs text-emerald-400/80 flex items-center gap-2 mb-2">
          <span>$ FACE_JURY.v2 // SESSION_</span>
          <span className="cursor"></span>
        </div>
        <h1 className="font-mono font-bold tracking-tight leading-[0.95] text-[clamp(2.5rem,8vw,5rem)]">
          <span className="text-neutral-100">FACE</span>{" "}
          <span className="glitch" data-text="JURY">JURY</span>
        </h1>
        <p className="mt-3 text-sm sm:text-base text-neutral-400 max-w-xl leading-relaxed">
          Three Gemini variants size you up. You decide who got closest to the truth.
        </p>
        <div className="mt-3 text-xs">
          <Link
            href="/solo"
            className="font-mono text-violet-300/70 hover:text-violet-300 transition-colors"
          >
            solo_mode (3.1 flash lite only) →
          </Link>
        </div>
      </header>

      {phase === "capture" && (
        <>
          <Capture onCapture={handleCapture} />
          {evalError && (
            <p className="mt-4 text-center font-mono text-red-400 text-sm">ERR: {evalError}</p>
          )}
        </>
      )}

      {phase === "evaluating" && imageDataUrl && (
        <div className="flex flex-col items-center gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageDataUrl}
            alt="Captured"
            className="max-w-xs border border-neutral-800 scale-x-[-1] grayscale-[0.2]"
          />
          <div className="font-mono text-emerald-300 text-sm flex items-center gap-2">
            <span className="inline-block w-2 h-2 bg-emerald-400 animate-pulse" />
            <span>// EVALUATING_FACE</span>
            <span className="cursor"></span>
          </div>
          <p className="text-neutral-500 text-xs font-mono">three models thinking in parallel…</p>
        </div>
      )}

      {phase === "results" && evalData && imageDataUrl && (
        <div className="flex flex-col gap-8">
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageDataUrl}
              alt="Captured"
              className="max-w-[180px] border border-emerald-400/30 scale-x-[-1]"
            />
            <span className="font-mono text-[10px] text-neutral-500">// SUBJECT_FRAME</span>
          </div>

          <div className={`grid gap-4 ${Object.keys(evalData.results).length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {MODEL_ORDER.map((key) => {
              const r = evalData.results[key];
              if (!r) return null;
              const theme = MODEL_THEME[key];
              return (
                <div
                  key={key}
                  className={`relative border ${theme.border} bg-neutral-950/60 p-5 flex flex-col gap-4 backdrop-blur-sm`}
                >
                  {/* corner tick decoration */}
                  <span className={`absolute -top-px -left-px w-3 h-3 border-t border-l ${theme.border}`} />
                  <span className={`absolute -top-px -right-px w-3 h-3 border-t border-r ${theme.border}`} />
                  <span className={`absolute -bottom-px -left-px w-3 h-3 border-b border-l ${theme.border}`} />
                  <span className={`absolute -bottom-px -right-px w-3 h-3 border-b border-r ${theme.border}`} />

                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.15em]">
                    <span className={theme.accent}>{theme.code} · {r.label}</span>
                    <span className="text-neutral-600 tabular">t={r.latencyMs}ms</span>
                  </div>

                  {r.error ? (
                    <p className="font-mono text-red-400 text-xs leading-relaxed break-words">
                      ERR: {r.error.slice(0, 200)}
                    </p>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-6xl tabular text-neutral-50 leading-none">
                          {r.age != null ? r.age : "??"}
                        </span>
                        <span className="font-mono text-xs text-neutral-500">years</span>
                        {r.confidence && (
                          <span className={`ml-auto font-mono text-[10px] uppercase ${theme.accent}`}>
                            conf::{r.confidence}
                          </span>
                        )}
                      </div>
                      {r.ageRange && (
                        <div className="font-mono text-[10px] text-neutral-500 -mt-2">
                          range: {r.ageRange[0]}–{r.ageRange[1]}
                        </div>
                      )}
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {r.description || "(no description)"}
                      </p>

                      {r.facets && (
                        <details
                          className="group"
                          open={!!expanded[key]}
                          onToggle={(e) =>
                            setExpanded((p) => ({ ...p, [key]: (e.target as HTMLDetailsElement).open }))
                          }
                        >
                          <summary
                            className={`cursor-pointer font-mono text-[10px] uppercase tracking-[0.15em] ${theme.accent} hover:opacity-80 select-none list-none flex items-center gap-1.5`}
                          >
                            <span className="inline-block transition-transform group-open:rotate-90">▸</span>
                            {expanded[key] ? "hide_analysis" : "show_analysis"}
                          </summary>
                          <dl className="mt-3 grid gap-1.5 font-mono text-[11px] leading-snug">
                            {FACET_ORDER.map(([k, label]) => {
                              const v = r.facets?.[k];
                              if (!v) return null;
                              return (
                                <div key={k} className="flex gap-2">
                                  <dt className={`shrink-0 w-16 ${theme.accent} opacity-80`}>{label}</dt>
                                  <dd className="text-neutral-300">{v}</dd>
                                </div>
                              );
                            })}
                          </dl>
                        </details>
                      )}
                    </>
                  )}

                  <div className="mt-auto pt-2 border-t border-neutral-800/80">
                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-neutral-500 mb-2">
                      // accuracy_rating
                    </p>
                    <StarRow
                      value={ratings[key]}
                      onChange={(v) => setRatings((p) => ({ ...p, [key]: v }))}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="relative border border-emerald-400/30 bg-neutral-950/60 p-5 flex flex-col gap-5">
            <span className="absolute -top-px -left-px w-3 h-3 border-t border-l border-emerald-400/40" />
            <span className="absolute -top-px -right-px w-3 h-3 border-t border-r border-emerald-400/40" />
            <span className="absolute -bottom-px -left-px w-3 h-3 border-b border-l border-emerald-400/40" />
            <span className="absolute -bottom-px -right-px w-3 h-3 border-b border-r border-emerald-400/40" />

            <h2 className="font-mono text-emerald-300 text-sm uppercase tracking-[0.15em]">
              &gt; ground_truth.required
            </h2>
            <div className="flex flex-col sm:flex-row gap-4">
              <label className="flex flex-col gap-1.5 flex-1">
                <span className="font-mono text-[10px] text-neutral-500 uppercase tracking-[0.15em]">
                  your_real_age
                </span>
                <input
                  type="number"
                  min={0}
                  max={130}
                  value={realAge}
                  onChange={(e) => setRealAge(e.target.value)}
                  placeholder="??"
                  className="font-mono tabular bg-neutral-950 border border-neutral-800 px-3 py-2.5 text-lg focus:outline-none focus:border-emerald-400/60 placeholder-neutral-700"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] text-neutral-500 uppercase tracking-[0.15em]">
                comment_optional
              </span>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="> who nailed it? who whiffed?"
                rows={3}
                className="font-mono bg-neutral-950 border border-neutral-800 px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-400/60 placeholder-neutral-700 resize-none"
              />
            </label>
            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                onClick={submitRating}
                disabled={submitting}
                className="font-mono uppercase tracking-[0.15em] bg-emerald-400 hover:bg-emerald-300 text-neutral-950 font-bold px-5 py-2.5 text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? "saving…" : "submit_verdict"}
              </button>
              <button
                type="button"
                onClick={reset}
                className="font-mono uppercase tracking-[0.15em] border border-neutral-700 hover:border-neutral-500 hover:text-neutral-100 text-neutral-400 px-5 py-2.5 text-xs transition-colors"
              >
                try_again
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "thanks" && (
        <div className="flex flex-col items-center gap-5 py-16">
          <div className="font-mono text-emerald-300 text-xs uppercase tracking-[0.2em]">
            &gt; verdict.recorded
          </div>
          <h2 className="font-mono text-3xl sm:text-4xl text-neutral-50 text-center">
            <span className="glitch" data-text="THANK YOU">THANK YOU</span>
          </h2>
          <p className="text-neutral-400 text-center max-w-md">
            Your judgment of the judges is logged. Another round?
          </p>
          <button
            type="button"
            onClick={reset}
            className="font-mono uppercase tracking-[0.15em] bg-emerald-400 hover:bg-emerald-300 text-neutral-950 font-bold px-5 py-2.5 text-xs"
          >
            go_again
          </button>
        </div>
      )}

      <footer className="mt-16 pt-6 border-t border-neutral-900 font-mono text-[10px] text-neutral-600 flex flex-wrap items-center justify-between gap-2">
        <span>// photos discarded after eval. only ai outputs + ratings persist.</span>
        <span>face_jury.v2 · {new Date().getFullYear()}</span>
      </footer>
    </main>
  );
}

function StarRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`text-2xl leading-none transition-colors ${
            n <= value ? "text-amber-300" : "text-neutral-700 hover:text-neutral-500"
          }`}
          aria-label={`Rate ${n} stars`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
