import type { SetupValues } from "../types";

const SETUP_KEY = "a2a-interview:setup:v1";
const INTERVIEW_KEY = "a2a-interview:interview:v1";

export function loadSetup(fallback: SetupValues): SetupValues {
  try {
    const raw = window.localStorage.getItem(SETUP_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<SetupValues>;
    return {
      ...fallback,
      ...saved,
      hiring: { ...fallback.hiring, ...(saved.hiring ?? {}) },
      candidate: { ...fallback.candidate, ...(saved.candidate ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export function saveSetup(values: SetupValues): void {
  try {
    window.localStorage.setItem(SETUP_KEY, JSON.stringify(values));
  } catch {
    // Storage can be unavailable in private browsing or when its quota is full.
  }
}

export function loadInterviewId(): string | null {
  try {
    return window.localStorage.getItem(INTERVIEW_KEY);
  } catch {
    return null;
  }
}

export function saveInterviewId(interviewId: string | null): void {
  try {
    if (interviewId) {
      window.localStorage.setItem(INTERVIEW_KEY, interviewId);
    } else {
      window.localStorage.removeItem(INTERVIEW_KEY);
    }
  } catch {
    // The app still works for this tab when storage is unavailable.
  }
}
