import type { LiveRubricRequirement, RequirementStatus } from "../types";

const STATUS_VALUES: Record<RequirementStatus, number> = {
  unknown: 0,
  weak: 0.25,
  partial: 0.6,
  strong: 1,
  concern: 0,
};

export function calculateRubricScore(requirements: LiveRubricRequirement[]): number {
  const totalWeight = requirements.reduce((sum, requirement) => sum + requirement.weight, 0);
  if (totalWeight === 0) return 0;

  const weightedScore = requirements.reduce(
    (sum, requirement) => sum + STATUS_VALUES[requirement.status] * requirement.weight,
    0,
  );
  const score = Math.round((weightedScore / totalWeight) * 100);
  const hasMustConcern = requirements.some(
    (requirement) => requirement.category === "must" && requirement.status === "concern",
  );
  return hasMustConcern ? Math.min(score, 40) : score;
}
