import { useEffect, useRef } from "react";
import confetti from "canvas-confetti";
import type { LiveRubric, Persona, Scorecard, StretchReveal as StretchRevealData } from "../../types";
import StatusPips from "../shared/StatusPips";
import StretchReveal from "./StretchReveal";
import VerdictStamp, { isPositive } from "./VerdictStamp";
import "./ScorecardOverlay.css";

interface ScorecardOverlayProps {
  scorecard: Scorecard;
  stretchReveal: StretchRevealData | null;
  rubric: LiveRubric | null;
  persona: Persona;
  starting: boolean;
  startError: string;
  onClose: () => void;
  onSelectTurn: (turn: number) => void;
  onRunAgain: () => Promise<void>;
  onNewInterview: () => void;
}

function ScoreRing({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="score-ring" role="img" aria-label={`Rubric score ${value} out of 100`}>
      <svg viewBox="0 0 110 110" aria-hidden="true">
        <circle className="ring-track" cx="55" cy="55" r={radius} />
        <circle
          className="ring-fill"
          cx="55"
          cy="55"
          r={radius}
          strokeDasharray={circumference}
          style={{ ["--ring-offset" as string]: `${circumference * (1 - value / 100)}`, ["--ring-full" as string]: `${circumference}` }}
        />
      </svg>
      <span className="score-ring-center">
        <span className="score-ring-value">{value}</span>
        <span className="score-ring-label">of 100</span>
      </span>
    </div>
  );
}

export default function ScorecardOverlay({
  scorecard,
  stretchReveal,
  rubric,
  persona,
  starting,
  startError,
  onClose,
  onSelectTurn,
  onRunAgain,
  onNewInterview,
}: ScorecardOverlayProps) {
  const celebrated = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const positive = isPositive(scorecard.verdict);

  useEffect(() => {
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", escape);
    };
  }, [onClose]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!positive || reducedMotion || celebrated.current) return;
    celebrated.current = true;
    const colors = ["#6a3dff", "#ff7a1a", "#ffd93d", "#2bd98f", "#ff3d7f"];
    const burst = (x: number, angle: number) =>
      confetti({ particleCount: 70, angle, spread: 62, startVelocity: 52, origin: { x, y: 0.62 }, colors, disableForReducedMotion: true });
    const timer = window.setTimeout(() => {
      burst(0.08, 60);
      burst(0.92, 120);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [positive]);

  const labels = new Map(rubric?.requirements.map((requirement) => [requirement.id, requirement]) ?? []);

  const lists = [
    { title: "Strengths", items: scorecard.strengths, className: "strengths" },
    { title: "Red flags", items: scorecard.red_flags, className: "red-flags" },
    { title: "Ask in the human round", items: scorecard.next_round_questions, className: "human-questions" },
  ];

  return (
    <div className="results-backdrop">
      <section className="results" role="dialog" aria-modal="true" aria-labelledby="scorecard-title">
        <button
          ref={closeButton}
          type="button"
          className="results-close"
          onClick={onClose}
          aria-label="Close scorecard and view the conversation"
        >
          ×
        </button>

        <header className={`results-hero ${positive ? "positive" : "negative"}`}>
          <div className="results-verdict">
            <span className="results-kicker">Final verdict</span>
            <VerdictStamp verdict={scorecard.verdict} />
          </div>
          <h1 id="scorecard-title">{scorecard.headline}</h1>
          <ScoreRing score={scorecard.score} />
        </header>

        <div className="results-body">
          <section className="results-reqs" aria-labelledby="requirements-title">
            <div className="results-section-head">
              <h2 id="requirements-title">Requirement check</h2>
              <span>Tap a round to see the answer</span>
            </div>
            <ul className="req-list">
              {scorecard.requirements.map((requirement) => {
                const meta = labels.get(requirement.id);
                return (
                  <li className={`req status-${requirement.status}`} key={requirement.id}>
                    <div className="req-top">
                      <StatusPips status={requirement.status} />
                      <strong>{meta?.label || requirement.id}</strong>
                      {meta?.category === "must" && <span className="req-must">Must</span>}
                    </div>
                    <div className="req-detail">
                      <span className={`status-word status-${requirement.status}`}>{requirement.status}</span>
                      <p>{requirement.evidence || "No evidence recorded."}</p>
                      <span className="req-turns">
                        {requirement.turns.map((turn) => (
                          <button type="button" key={turn} onClick={() => onSelectTurn(turn)}>
                            R{turn}
                          </button>
                        ))}
                      </span>
                    </div>
                  </li>
                );
              })}
              {scorecard.requirements.length === 0 && (
                <li className="results-empty">No final requirement assessments were provided.</li>
              )}
            </ul>
          </section>

          <aside className="results-side">
            <StretchReveal reveal={stretchReveal} persona={persona} onSelectTurn={onSelectTurn} />
            {lists.map((list) => (
              <section className={`results-list ${list.className}`} key={list.title}>
                <h2>{list.title}</h2>
                {list.items.length ? (
                  <ul>
                    {list.items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                  </ul>
                ) : (
                  <p>None reported.</p>
                )}
              </section>
            ))}
          </aside>
        </div>

        {startError && <p className="form-error" role="alert">{startError}</p>}
        <footer className="results-actions">
          <button type="button" className="button button-ghost" onClick={onNewInterview} disabled={starting}>
            New interview
          </button>
          <button type="button" className="button" onClick={onClose} disabled={starting}>
            View conversation
          </button>
          <button type="button" className="button button-go" onClick={() => void onRunAgain()} disabled={starting}>
            {starting ? "Starting…" : "Run it back"}
          </button>
        </footer>
      </section>
    </div>
  );
}
