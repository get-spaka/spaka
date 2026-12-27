import { type AgentStatus, accountOf, accountReady } from "../../shared/ipc";
import { t } from "./strings";

/**
 * Whether a failed turn's error tells of an account that works again: the
 * conversation keeps the error, which is no longer true. Claude's own is
 * settled by Claude's sign-in, whatever the model now; the others name no
 * account, only "the model of this website", so the model's account settles them.
 */
export function accountErrorSettled(error: string, status: AgentStatus, model: string): boolean {
  const { signInNeeded, accountNeeded, gcloudSignInNeeded } = t.errors;
  // Claude's state unknown (at launch, before the first check) counts as connected elsewhere; here nothing is settled yet.
  if (error === signInNeeded) return status.auth === "signed-in" && !status.trouble?.claude;
  if (error !== accountNeeded && error !== gcloudSignInNeeded) return false;
  return accountReady(status, model) && !(accountOf(model) === "claude" && status.auth === "unknown");
}
