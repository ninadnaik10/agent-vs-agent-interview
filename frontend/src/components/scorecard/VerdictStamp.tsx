import type { Verdict } from "../../types";
import "./VerdictStamp.css";

interface VerdictStampProps {
  verdict: Verdict;
}

const verdictLabels: Record<Verdict, string> = {
  strong_hire: "Strong hire",
  hire: "Hire",
  lean_no: "Lean no",
  no_hire: "No hire",
};

export function isPositive(verdict: Verdict) {
  return verdict === "strong_hire" || verdict === "hire";
}

export default function VerdictStamp({ verdict }: VerdictStampProps) {
  return (
    <div className={`verdict-stamp ${isPositive(verdict) ? "positive" : "negative"}`}>
      {verdictLabels[verdict]}
    </div>
  );
}
