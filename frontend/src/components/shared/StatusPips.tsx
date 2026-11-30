import type { RequirementStatus } from "../../types";

interface StatusPipsProps {
  status: RequirementStatus;
}

/** Four segments that fill as evidence improves; all red for a concern. */
export default function StatusPips({ status }: StatusPipsProps) {
  return (
    <span className={`pips status-${status}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
