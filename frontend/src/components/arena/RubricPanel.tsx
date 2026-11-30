import { useState } from "react";
import type { LiveRubric, RequirementStatus, RubricCategory } from "../../types";
import RubricRow from "./RubricRow";
import "./RubricPanel.css";

interface RubricPanelProps {
  rubric: LiveRubric | null;
  onSelectTurn: (turn: number) => void;
}

const groups: { category: RubricCategory; label: string }[] = [
  { category: "must", label: "Must have" },
  { category: "nice", label: "Nice to have" },
  { category: "values", label: "Values" },
];

const tallyOrder: RequirementStatus[] = ["strong", "partial", "weak", "concern", "unknown"];

export default function RubricPanel({ rubric, onSelectTurn }: RubricPanelProps) {
  const [open, setOpen] = useState(false);
  const requirements = rubric?.requirements ?? [];
  const covered = requirements.filter((requirement) => requirement.status !== "unknown").length;
  const latestRevision = requirements.reduce(
    (latest, requirement) => (requirement.turn !== undefined && requirement.turn > latest.turn
      ? { id: requirement.id, turn: requirement.turn }
      : latest),
    { id: "", turn: -1 },
  );

  const tally = tallyOrder
    .map((status) => ({ status, count: requirements.filter((r) => r.status === status).length }))
    .filter((entry) => entry.count > 0);

  return (
    <aside className={`rubric ${open ? "mobile-open" : ""}`} aria-label="Live rubric">
      <button
        type="button"
        className="rubric-mobile-toggle"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <span>Live rubric</span>
        <strong>{covered}/{requirements.length || "–"} covered</strong>
        <span aria-hidden="true">{open ? "▲" : "▼"}</span>
      </button>

      <div className="rubric-content">
        <header className="rubric-head">
          <div className="rubric-head-top">
            <span className="rubric-owner"><span aria-hidden="true">🧐</span> Hiring Agent’s rubric</span>
            {requirements.length > 0 && (
              <span className="rubric-coverage">{covered}/{requirements.length}</span>
            )}
          </div>
          <h2>{rubric?.role_title || "Building the rubric…"}</h2>
          {requirements.length > 0 && (
            <div className="coverage-track" aria-hidden="true">
              <span style={{ width: `${(covered / requirements.length) * 100}%` }} />
            </div>
          )}
        </header>

        <div className="rubric-groups">
          {!rubric && (
            <div className="rubric-skeleton" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((index) => <span key={index} style={{ animationDelay: `${index * 120}ms` }} />)}
            </div>
          )}
          {rubric && requirements.length === 0 && (
            <p className="rubric-empty">No requirements were found in the job description.</p>
          )}
          {groups.map((group) => {
            const items = requirements.filter((requirement) => requirement.category === group.category);
            if (!items.length) return null;
            return (
              <section className={`rubric-group group-${group.category}`} key={group.category}>
                <h3>{group.label}</h3>
                <div className="rubric-rows">
                  {items.map((requirement) => (
                    <RubricRow
                      key={requirement.id}
                      requirement={requirement}
                      latest={requirement.id === latestRevision.id}
                      onSelectTurn={onSelectTurn}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {tally.length > 0 && (
          <footer className="rubric-tally" aria-label="Status summary">
            {tally.map(({ status, count }) => (
              <span key={status} className={`tally tally-${status}`}>
                <i aria-hidden="true" />
                {count} {status}
              </span>
            ))}
          </footer>
        )}
      </div>
    </aside>
  );
}
