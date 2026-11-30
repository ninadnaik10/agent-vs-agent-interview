import type { Persona, SetupValues } from "../../types";
import "./InterviewOptions.css";

interface InterviewOptionsProps {
  values: SetupValues;
  onChange: (values: SetupValues) => void;
  starting: boolean;
}

const personas: { value: Persona; label: string; description: string; emoji: string }[] = [
  { value: "honest", label: "Honest", description: "Sticks to what the resume says", emoji: "😇" },
  { value: "embellisher", label: "Embellisher", description: "Stretches the truth to land the job", emoji: "🤥" },
];

const MIN = 4;
const MAX = 12;

export default function InterviewOptions({ values, onChange, starting }: InterviewOptionsProps) {
  const setQuestions = (next: number) =>
    onChange({ ...values, max_questions: Math.max(MIN, Math.min(MAX, next)) });

  return (
    <div className="interview-options">
      <fieldset className="persona-picker" disabled={starting}>
        <legend>How should the candidate play it?</legend>
        <div className="persona-cards">
          {personas.map((persona) => {
            const selected = values.persona === persona.value;
            return (
              <label key={persona.value} className={`persona-card ${persona.value} ${selected ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="persona"
                  value={persona.value}
                  checked={selected}
                  onChange={() => onChange({ ...values, persona: persona.value })}
                />
                <span className="persona-emoji" aria-hidden="true">{persona.emoji}</span>
                <span className="persona-copy">
                  <strong>{persona.label}</strong>
                  <small>{persona.description}</small>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="question-stepper">
        <span className="question-stepper-label" id="question-count-label">Questions</span>
        <div className="stepper" role="group" aria-labelledby="question-count-label">
          <button
            type="button"
            onClick={() => setQuestions(values.max_questions - 1)}
            disabled={starting || values.max_questions <= MIN}
            aria-label="Fewer questions"
          >
            −
          </button>
          <output aria-live="polite">{values.max_questions}</output>
          <button
            type="button"
            onClick={() => setQuestions(values.max_questions + 1)}
            disabled={starting || values.max_questions >= MAX}
            aria-label="More questions"
          >
            +
          </button>
        </div>
        <small>The interviewer can wrap up early.</small>
      </div>
    </div>
  );
}
