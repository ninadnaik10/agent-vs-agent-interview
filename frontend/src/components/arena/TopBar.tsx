import type { InterviewPhase, Persona } from "../../types";
import "./TopBar.css";

interface TopBarProps {
  suspicion: { value: number; reason: string };
  fitScore: number;
  currentQuestion: number;
  maxQuestions: number;
  persona: Persona;
  phase: InterviewPhase;
  speaking: "hiring" | "candidate" | null;
}

const phaseLabels: Record<InterviewPhase, string> = {
  setup: "Agents warming up",
  interview: "Interview in progress",
  closing: "Closing statements",
  scoring: "Judges are scoring",
  done: "Final verdict is in",
};

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export default function TopBar({
  suspicion,
  fitScore,
  currentQuestion,
  maxQuestions,
  persona,
  phase,
  speaking,
}: TopBarProps) {
  const sus = clamp(suspicion.value);
  const fit = clamp(fitScore);

  return (
    <header className="hud">
      <div className={`hud-side hud-hiring ${speaking === "hiring" ? "is-speaking" : ""}`}>
        <span className="hud-avatar" aria-hidden="true">🧐</span>
        <div className="hud-meta">
          <div className="hud-nameplate">
            <strong>Hiring Agent</strong>
          </div>
          <div
            className="hud-bar"
            role="meter"
            aria-label="Hiring Agent suspicion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={sus}
            aria-valuetext={`${sus} percent. ${suspicion.reason}`}
          >
            <span className="hud-bar-fill suspicion" style={{ width: `${sus}%` }} />
            <span className="hud-bar-label">
              <span>Suspicion</span>
              <b>{sus}%</b>
            </span>
          </div>
          <p className="hud-caption" title={suspicion.reason}>{suspicion.reason}</p>
        </div>
      </div>

      <div className="hud-center">
        <div className="round-shield" aria-label={`Question ${currentQuestion} of ${maxQuestions}`}>
          <span className="round-word">Round</span>
          <span className="round-number">
            {currentQuestion || "–"}
            <small>/{maxQuestions}</small>
          </span>
        </div>
        <span className={`hud-phase phase-${phase}`}>
          <i aria-hidden="true" />
          {phaseLabels[phase]}
        </span>
      </div>

      <div className={`hud-side hud-candidate ${speaking === "candidate" ? "is-speaking" : ""}`}>
        <span className="hud-avatar" aria-hidden="true">🙋</span>
        <div className="hud-meta">
          <div className="hud-nameplate">
            <strong>Candidate Agent</strong>
            <span className={`persona-tag ${persona}`}>
              {persona === "honest" ? "😇 Honest" : "🤥 Embellisher"}
            </span>
          </div>
          <div
            className="hud-bar"
            role="meter"
            aria-label="Candidate fit score so far"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fit}
          >
            <span className="hud-bar-fill fit" style={{ width: `${fit}%` }} />
            <span className="hud-bar-label">
              <b>{fit}</b>
              <span>Fit score</span>
            </span>
          </div>
          <p className="hud-caption">Weighted from the live rubric</p>
        </div>
      </div>
    </header>
  );
}
