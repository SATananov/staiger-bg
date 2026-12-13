type SignOutScope = "global" | "local";
type SignOut = (options: { scope: SignOutScope }) => Promise<{ error: unknown | null }>;

/** Terminate the current session, falling back to local cookie removal if global sign-out fails. */
export async function terminateStaffSession(signOut: SignOut): Promise<boolean> {
  try {
    const result = await signOut({ scope: "global" });
    if (!result.error) return true;
  } catch {
    // A thrown global sign-out failure still gets the local session cleanup attempt.
  }

  try {
    const result = await signOut({ scope: "local" });
    return !result.error;
  } catch {
    return false;
  }
}
