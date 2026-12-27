import { NextResponse } from "next/server";

/** Small helpers shared by the API routes. */

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status });
export const forbidden = () => jsonError("Forbidden.", 403);
export const invalidBody = () => jsonError("Invalid request body.", 400);

/** The request's JSON object, or null when it is missing or not an object. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Trimmed text, or "" when the value is not text. */
export const cleanText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A page number of 1 or more from the address. */
export const readPage = (value: string | null) => Math.max(1, parseInt(value ?? "1", 10) || 1);
