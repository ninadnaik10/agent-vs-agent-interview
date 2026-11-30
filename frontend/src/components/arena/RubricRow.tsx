import type { LiveRubricRequirement } from "../../types";
import StatusPips from "../shared/StatusPips";
import "./RubricRow.css";

interface RubricRowProps {
  requirement: LiveRubricRequirement;
  latest: boolean;
  onSelectTurn: (turn: number) => void;
}

export default function RubricRow({ requirement, latest, onSelectTurn }: RubricRowProps) {
  const clickable = requirement.turn !== undefined;
  return (
    <button
      type="button"
      key={`row-${requirement.revision}`}
      className={`rubric-row status-${requirement.status} ${latest ? "is-latest" : ""} ${
        requirement.revision > 0 ? "has-update" : ""
      }`}
      onClick={() => requirement.turn !== undefined && onSelectTurn(requirement.turn)}
      disabled={!clickable}
      aria-label={`${requirement.label}. ${requirement.status}${
        requirement.turn !== undefined ? `. Evidence from round ${requirement.turn}` : ""
      }`}
    >
      <span className="rubric-row-top">
        <span className="requirement-label">{requirement.label}</span>
        <StatusPips key={`pips-${requirement.revision}`} status={requirement.status} />
      </span>
      {requirement.evidence ? (
        <span key={`ev-${requirement.revision}`} className="requirement-evidence">
          <span className={`status-word status-${requirement.status}`}>{requirement.status}</span>
          <span className="evidence-text">{requirement.evidence}</span>
          <span className="evidence-turn">R{requirement.turn}</span>
        </span>
      ) : (
        <span className="requirement-evidence waiting">
          <span className="status-word status-unknown">Not probed yet</span>
        </span>
      )}
    </button>
  );
}
