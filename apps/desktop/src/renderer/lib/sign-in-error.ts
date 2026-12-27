import type { ConversationItem } from "../../shared/conversation";
import { t } from "./strings";

/**
 * Whether a turn failed because Claude was not signed in, and Claude was signed
 * in to since (#229): the conversation keeps the error, which is no longer true.
 * A status without trouble would not tell: an ended sign-in is known only once a
 * turn fails, and forgotten when Spaka is opened again.
 */
export function signInErrorSettled(item: ConversationItem, claudeSignedInAt: number): boolean {
  return (
    item.kind === "agent" &&
    item.status === "failed" &&
    item.error === t.errors.signInNeeded &&
    // A turn that outlived the sign-in kept the old one: its error came after.
    (item.failedAt ?? item.at) < claudeSignedInAt
  );
}
