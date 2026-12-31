export type PasswordAccess = "allowed" | "unauthenticated" | "not_staff" | "mfa_required" | "mfa_enroll" | "mfa_unavailable" | "unavailable";

export function passwordAccessDecision(input: {
  authenticated: boolean;
  activeStaff: boolean;
  assurance: string | null | undefined;
  verifiedFactors: readonly { factor_type: string; status: string }[];
}): PasswordAccess {
  if (!input.authenticated) return "unauthenticated";
  if (!input.activeStaff) return "not_staff";
  if (input.assurance === "aal2") return "allowed";
  if (input.assurance !== "aal1") return "unavailable";
  const verified = input.verifiedFactors.filter((factor) => factor.status === "verified");
  if (verified.some((factor) => factor.factor_type === "totp")) return "mfa_required";
  if (verified.length) return "mfa_unavailable";
  return "mfa_enroll";
}

export function authCallbackMode(code: string, tokenHash: string, type: string): "code" | "invite" | "recovery" | null {
  if (code && tokenHash) return null;
  if (code && code.length <= 2048 && !type) return "code";
  if (!code && tokenHash && tokenHash.length <= 2048 && (type === "invite" || type === "recovery")) return type;
  return null;
}
