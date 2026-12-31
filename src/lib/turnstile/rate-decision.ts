export function sharedLimitDecision(data: unknown, error: unknown): "valid" | "rate" | "unavailable" {
  if (error || typeof data !== "boolean") return "unavailable";
  return data ? "valid" : "rate";
}
