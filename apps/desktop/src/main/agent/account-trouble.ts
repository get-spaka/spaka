import type { AccountTrouble, AgentAccount } from "../../shared/ipc";

/**
 * What Spaka knows of an account's trouble (Q776): its sign-in ended, its key
 * was refused, or its provider did not answer. The OpenAI, Gemini and Mistral
 * keys are checked by asking for the provider's list of models, OpenRouter's
 * by asking for the key's own limits, which costs nothing; the other accounts
 * are known when a turn fails.
 */

/** The accounts whose key is checked when it is given and when the accounts are checked again. */
export type CheckedAccount = "openai" | "gemini" | "openrouter" | "mistral";
export const CHECKED_ACCOUNTS: readonly CheckedAccount[] = ["openai", "gemini", "openrouter", "mistral"];

/** Where the keys are checked; a check points them at its own fake. */
export type CheckUrls = Record<CheckedAccount, string>;
export const PROVIDER_URLS: CheckUrls = {
  openai: "https://api.openai.com/v1/models",
  gemini: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
  openrouter: "https://openrouter.ai/api/v1/key",
  mistral: "https://api.mistral.ai/v1/models",
};

/** A key, asked for the provider's models or its own limits: undefined when it works. */
export async function checkKey(
  account: CheckedAccount,
  key: string,
  urls: CheckUrls = PROVIDER_URLS,
  timeoutMs = 8_000,
): Promise<AccountTrouble | undefined> {
  const headers: Record<string, string> =
    account === "gemini" ? { "x-goog-api-key": key } : { authorization: `Bearer ${key}` };
  let response: Response;
  try {
    response = await fetch(urls[account], { headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return "unreachable";
  }
  await response.body?.cancel().catch(() => {});
  if (response.ok || response.status === 429) return undefined;
  // Google answers 400 API_KEY_INVALID for a key it does not know.
  if (response.status === 401 || response.status === 403 || (account === "gemini" && response.status === 400))
    return "refused";
  return response.status >= 500 ? "unreachable" : undefined;
}

const NETWORK =
  /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|getaddrinfo|socket hang up|network error|connection error|unable to connect/i;
const SIGN_IN =
  /\b401\b|\b403\b|unauthori[sz]ed|invalid.?api.?key|api key|no credentials|not configured|invalid_grant|reconnect|not logged in|log ?in|authenticat/i;

const NOT_THE_KEY = /flagged|moderation|key limit/i;

/** A refusal that says nothing of the key: OpenRouter's 403 for a flagged message or a key past its limit. */
export const notTheKey = (error: string) => NOT_THE_KEY.test(error);

/** How a turn ended for its account: it worked, the provider refused it, or did not answer. */
export type TurnOutcome = "ok" | "denied" | "no-answer";

/** What a failed turn's error says of its account, if anything. */
export function outcomeOf(error: string): TurnOutcome | undefined {
  if (NETWORK.test(error)) return "no-answer";
  // OpenRouter answers 403 to a message its moderation flagged, and to a key past the limit set on it: the key is good.
  if (NOT_THE_KEY.test(error)) return undefined;
  if (SIGN_IN.test(error)) return "denied";
  return undefined;
}

/** A refusal is a refused key for an account on a key, an ended sign-in for one signed in. */
export function troubleOf(outcome: TurnOutcome, onKey: boolean): AccountTrouble | undefined {
  if (outcome === "no-answer") return "unreachable";
  if (outcome === "denied") return onKey ? "refused" : "ended";
  return undefined;
}

/** The troubles of the accounts, kept until a turn succeeds, a sign-in is made again or the key changes. */
export class AccountTroubles {
  private troubles = new Map<AgentAccount, AccountTrouble>();

  constructor(private readonly changed: () => void) {}

  set(account: AgentAccount, trouble: AccountTrouble | undefined) {
    if (this.troubles.get(account) === trouble) return;
    if (trouble) this.troubles.set(account, trouble);
    else this.troubles.delete(account);
    this.changed();
  }

  get(account: AgentAccount) {
    return this.troubles.get(account);
  }

  /** Forgets the troubles that may have passed by themselves: no answer, once the connection is back. */
  forgetUnreachable() {
    for (const [account, trouble] of this.troubles) if (trouble === "unreachable") this.set(account, undefined);
  }

  /** The troubles of the accounts still connected. */
  of(connected: (account: AgentAccount) => boolean): Partial<Record<AgentAccount, AccountTrouble>> | undefined {
    const listed = [...this.troubles].filter(([account]) => connected(account));
    return listed.length ? Object.fromEntries(listed) : undefined;
  }
}
