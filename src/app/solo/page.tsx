"use client";

import Link from "next/link";
import { useState } from "react";
import Capture from "../../components/Capture";

type Facets = {
  skin: string;
  eyes: string;
  forehead: string;
  midface: string;
  hair: string;
  other: string;
};

type ModelResult = {
  model: string;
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

type EvaluateSoloResponse = {
  submissionId: string | null;
  result: ModelResult;
};

type Phase = "capture" | "evaluating" | "result" | "thanks";

const FACET_ORDER: Array<[keyof Facets, string]> = [
  ["skin", "SKIN"],
  ["eyes", "EYES"],
  ["forehead", "FOREHEAD"],
  ["midface", "MIDFACE"],
  ["hair", "HAIR"],
  ["other", "OTHER"],
];

export default function SoloPage() {
  const [phase, setPhase] = useState<Phase>("capture");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [data, setData] = useState<EvaluateSoloResponse | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [realAge, setRealAge] = useState<string>("");
  const [comment, setComment] = useState<string>("");
  const [rating, setRating] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  async function handleCapture(dataUrl: string) {
    setImageDataUrl(dataUrl);
    setPhase("evaluating");
    setEvalError(null);
    try {
      const res = await fetch("/api/evaluate-solo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Eval failed (${res.status})`);
      }
      const json: EvaluateSoloResponse = await res.json();
      setData(json);
      setPhase("result");
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : "Unknown error");
      setPhase("capture");
    }
  }

  async function submitRating() {
    if (!data?.submissionId) return;
    setSubmitting(true);
    try {
      await fetch("/api/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: data.submissionId,
          realAge: realAge.trim() === "" ? null : Number(realAge),
          comment: comment.trim() || null,
          ratings: { g31lite: rating || null },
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
    setData(null);
    setEvalError(null);
    setRealAge("");
    setComment("");
    setRating(0);
  }

  return (
    <main className="flex-1 px-4 py-6 sm:py-10 max-w-3xl mx-auto w-full font-sans">
      <header className="mb-8 sm:mb-12">
        <div className="font-mono text-[10px] sm:text-xs text-violet-300/80 flex items-center gap-2 mb-2">
          <span>$ FACE_JURY.solo // GEMINI-3.1-FLASH-LITE_</span>
          <span className="cursor"></span>
        </div>
        <h1 className="font-mono font-bold tracking-tight leading-[0.95] text-[clamp(2.5rem,8vw,5rem)]">
          <span className="text-neutral-100">SOLO</span>{" "}
          <span className="glitch" data-text="JUDGE">JUDGE</span>
        </h1>
        <p className="mt-3 text-sm sm:text-base text-neutral-400 max-w-xl leading-relaxed">
          One model. One verdict. Gemini 3.1 Flash Lite looks at your face and tells you what it sees.
        </p>
        <div className="mt-3 text-xs">
          <Link
            href="/"
            className="font-mono text-emerald-300/70 hover:text-emerald-300 transition-colors"
          >
            ← back_to_jury (3 models)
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
          <div className="font-mono text-violet-300 text-sm flex items-center gap-2">
            <span className="inline-block w-2 h-2 bg-violet-400 animate-pulse" />
            <span>// ANALYZING</span>
            <span className="cursor"></span>
          </div>
        </div>
      )}

      {phase === "result" && data && imageDataUrl && (
        <div className="flex flex-col gap-8">
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageDataUrl}
              alt="Captured"
              className="max-w-[180px] border border-violet-400/30 scale-x-[-1]"
            />
            <span className="font-mono text-[10px] text-neutral-500">// SUBJECT_FRAME</span>
          </div>

          {data.result.error ? (
            <div className="relative border border-red-400/30 bg-neutral-950/60 p-6">
              <p className="font-mono text-red-400 text-sm">ERR: {data.result.error}</p>
            </div>
          ) : (
            <div className="relative border border-violet-400/30 bg-neutral-950/60 p-6 sm:p-8 flex flex-col gap-5">
              <span className="absolute -top-px -left-px w-3 h-3 border-t border-l border-violet-400/60" />
              <span className="absolute -top-px -right-px w-3 h-3 border-t border-r border-violet-400/60" />
              <span className="absolute -bottom-px -left-px w-3 h-3 border-b border-l border-violet-400/60" />
              <span className="absolute -bottom-px -right-px w-3 h-3 border-b border-r border-violet-400/60" />

              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.15em]">
                <span className="text-violet-300">0x01 · {data.result.label}</span>
                <span className="text-neutral-600 tabular">t={data.result.latencyMs}ms</span>
              </div>

              <div className="flex items-end gap-4 flex-wrap">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono font-bold text-[5rem] sm:text-[7rem] tabular text-neutral-50 leading-none">
                    {data.result.age != null ? data.result.age : "??"}
                  </span>
                  <span className="font-mono text-sm text-neutral-500">years</span>
                </div>
                <div className="flex flex-col gap-1 ml-auto">
                  {data.result.ageRange && (
                    <span className="font-mono text-xs text-neutral-400 tabular">
                      range: {data.result.ageRange[0]}–{data.result.ageRange[1]}
                    </span>
                  )}
                  {data.result.confidence && (
                    <span className="font-mono text-xs uppercase text-violet-300">
                      conf::{data.result.confidence}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-base text-neutral-100 leading-relaxed">
                {data.result.description || "(no description)"}
              </p>

              {data.result.facets && (
                <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 font-mono text-[12px] leading-snug border-t border-neutral-800/80 pt-4">
                  {FACET_ORDER.map(([k, label]) => {
                    const v = data.result.facets?.[k];
                    if (!v) return null;
                    return (
                      <div key={k} className="flex gap-2">
                        <dt className="shrink-0 w-16 text-violet-300/80">{label}</dt>
                        <dd className="text-neutral-300">{v}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}

              <div className="border-t border-neutral-800/80 pt-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-neutral-500 mb-2">
                  // accuracy_rating
                </p>
                <StarRow value={rating} onChange={setRating} />
              </div>
            </div>
          )}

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
                placeholder="> did it nail it?"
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
          <div className="font-mono text-violet-300 text-xs uppercase tracking-[0.2em]">
            &gt; verdict.recorded
          </div>
          <h2 className="font-mono text-3xl sm:text-4xl text-neutral-50 text-center">
            <span className="glitch" data-text="THANK YOU">THANK YOU</span>
          </h2>
          <p className="text-neutral-400 text-center max-w-md">
            Want another go?
          </p>
          <button
            type="button"
            onClick={reset}
            className="font-mono uppercase tracking-[0.15em] bg-violet-400 hover:bg-violet-300 text-neutral-950 font-bold px-5 py-2.5 text-xs"
          >
            go_again
          </button>
        </div>
      )}

      <footer className="mt-16 pt-6 border-t border-neutral-900 font-mono text-[10px] text-neutral-600 flex flex-wrap items-center justify-between gap-2">
        <span>// photos discarded after eval. only ai outputs + ratings persist.</span>
        <span>face_jury.solo · {new Date().getFullYear()}</span>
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
