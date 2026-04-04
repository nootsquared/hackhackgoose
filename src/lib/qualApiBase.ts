/**
 * Base URL for the Python qualitative API.
 *
 * - Explicit NEXT_PUBLIC_QUAL_API_BASE wins (any environment).
 * - Production builds default to same-origin `/_/backend` (Vercel Python service).
 * - Local dev defaults to uvicorn on 127.0.0.1:8000.
 */
export function getQualApiBase(): string {
  const explicit = process.env.NEXT_PUBLIC_QUAL_API_BASE?.trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === "production") return "/_/backend";
  return "http://127.0.0.1:8000";
}
