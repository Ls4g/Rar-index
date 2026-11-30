export type SignUpOutcome =
  | { kind: "error"; message: string }
  | { kind: "signed-in" }
  | { kind: "check-email" };

export function signUpOutcome(error: { message: string } | null, hasSession: boolean): SignUpOutcome {
  if (error) return { kind: "error", message: error.message };
  return hasSession ? { kind: "signed-in" } : { kind: "check-email" };
}

// Drops calls made while an earlier one is still running, so a double click
// cannot fire a second request before React re-renders the disabled button.
export function createSubmitGuard() {
  let inFlight = false;
  return async function guarded<T>(run: () => Promise<T>): Promise<T | undefined> {
    if (inFlight) return undefined;
    inFlight = true;
    try {
      return await run();
    } finally {
      inFlight = false;
    }
  };
}
