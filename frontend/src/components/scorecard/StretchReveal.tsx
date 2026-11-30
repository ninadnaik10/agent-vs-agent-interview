import type { Persona, StretchReveal as StretchRevealData } from "../../types";
import "./StretchReveal.css";

interface StretchRevealProps {
  reveal: StretchRevealData | null;
  persona: Persona;
  onSelectTurn: (turn: number) => void;
}

export default function StretchReveal({ reveal, persona, onSelectTurn }: StretchRevealProps) {
  const turns = reveal?.stretched_turns ?? [];
  const total = reveal?.total ?? turns.length;
  const caught = reveal?.caught ?? 0;
  const clean = turns.length === 0;

  return (
    <section className={`lie-detector ${clean ? "clean" : ""}`} aria-labelledby="stretch-title">
      <header className="lie-head">
        <span className="lie-icon" aria-hidden="true">{clean ? "😇" : "🤥"}</span>
        <div>
          <h2 id="stretch-title">Lie detector</h2>
          <p>{persona === "embellisher" ? "Candidate played it as the Embellisher" : "Candidate played it honest"}</p>
        </div>
        {!clean && (
          <span className="lie-score" aria-label={`${caught} of ${total} stretches caught`}>
            {caught}<small>/{total}</small>
          </span>
        )}
      </header>

      {clean ? (
        <p className="lie-summary">No stretches. The candidate stayed on the resume the whole way.</p>
      ) : (
        <>
          <p className="lie-summary">
            Stretched the truth in {total} {total === 1 ? "answer" : "answers"}. The interviewer caught{" "}
            {caught === total ? "every one" : caught === 0 ? "none of them" : `${caught}`}.
          </p>
          <div className="lie-turns">
            {turns.map((turn) => {
              const wasCaught = reveal?.suspected_turns.includes(turn) ?? false;
              return (
                <button
                  type="button"
                  key={turn}
                  className={`lie-turn ${wasCaught ? "caught" : "missed"}`}
                  onClick={() => onSelectTurn(turn)}
                  aria-label={`Round ${turn}, ${wasCaught ? "caught" : "missed"}. View answer.`}
                >
                  <span aria-hidden="true">{wasCaught ? "✓" : "✕"}</span>
                  Round {turn}
                  <em>{wasCaught ? "caught" : "slipped by"}</em>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
