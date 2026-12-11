import { type AgentAccount, orderedAccounts } from "../../shared/ipc";

/**
 * The whole order kept, once the connected accounts' order is `connected`: those
 * in their new order, then the others in the order they had.
 */
export function reorder(order: readonly AgentAccount[], connected: readonly AgentAccount[]): AgentAccount[] {
  return [...connected, ...orderedAccounts(order).filter((a) => !connected.includes(a))];
}

/** `list` with `from` moved to where `to` is. */
export function moved<T>(list: readonly T[], from: T, to: T): T[] {
  const rest = list.filter((x) => x !== from);
  const at = list.indexOf(to);
  rest.splice(at, 0, from);
  return rest;
}
