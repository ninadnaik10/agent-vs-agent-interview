import { apiUrl } from "./config";
import type { Samples, StartInterviewInput } from "./types";

async function responseError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "detail" in body) {
      const detail = body.detail;
      if (typeof detail === "string") return detail;
      if (Array.isArray(detail)) {
        return detail
          .map((item) => {
            if (typeof item === "object" && item !== null && "msg" in item) {
              return String(item.msg);
            }
            return String(item);
          })
          .join(". ");
      }
    }
  } catch {
    return `Request failed with status ${response.status}.`;
  }
  return `Request failed with status ${response.status}.`;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(url), init);
  if (!response.ok) throw new Error(await responseError(response));
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function getSamples(): Promise<Samples> {
  return request<Samples>("/api/samples");
}

export function startInterview(input: StartInterviewInput): Promise<{ interview_id: string }> {
  return request<{ interview_id: string }>("/api/interviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function stopInterview(interviewId: string): Promise<void> {
  await request<unknown>(`/api/interviews/${interviewId}/stop`, { method: "POST" });
}
