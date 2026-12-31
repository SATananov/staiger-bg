import "server-only";
import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { getSiteOrigin } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sharedLimitDecision } from "./rate-decision";
import { verifyTurnstileToken, type TurnstileAction } from "./verify";

const attempts = new Map<string, { count: number; until: number }>();
function localAttemptAllowed(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.until <= now) {
    if (attempts.size >= 4096) {
      for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
      if (attempts.size >= 4096) return false;
    }
    attempts.set(key, { count: 1, until: now + 60_000 });
    return true;
  }
  return ++entry.count <= 30;
}

export async function verifyPublicSubmission(request: NextRequest, token: unknown, action: TurnstileAction) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const rateSecret = process.env.TURNSTILE_RATE_LIMIT_SECRET;
  if (!secret || !rateSecret || rateSecret.length < 32) return "unavailable" as const;
  let hostnames: string[];
  try {
    hostnames = process.env.TURNSTILE_ALLOWED_HOSTNAMES
      ? process.env.TURNSTILE_ALLOWED_HOSTNAMES.split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
      : [new URL(getSiteOrigin()).hostname.toLowerCase()];
  } catch { return "unavailable" as const; }
  // Only trust the platform-provided client IP on Netlify.
  const ip = process.env.NETLIFY ? request.headers.get("x-nf-client-connection-ip") || "unknown" : "local";
  const bucket = createHmac("sha256", rateSecret).update(ip).digest("hex");
  if (!localAttemptAllowed(bucket)) return "rate" as const;
  const result = await verifyTurnstileToken({ token, secret, action, hostnames,
    allowTestKeys: process.env.NODE_ENV !== "production" && process.env.TURNSTILE_TEST_MODE === "1" });
  if (result !== "valid") return result;
  try {
    // Shared database limits cover separate serverless instances after verification.
    const { data, error } = await createSupabaseServiceClient().rpc("limit_public_turnstile_submission", {
      p_bucket: bucket, p_action: action,
    });
    return sharedLimitDecision(data, error);
  } catch { return "unavailable" as const; }
}

export function turnstileFailure(result: "invalid" | "unavailable" | "rate") {
  return result === "rate" ? { status: 429, error: "rate" }
    : result === "invalid" ? { status: 400, error: "turnstile" }
    : { status: 503, error: "unavailable" };
}
