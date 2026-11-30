const configuredBackend = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() ?? "";

export const BACKEND_URL = configuredBackend.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${BACKEND_URL}${path}`;
}
