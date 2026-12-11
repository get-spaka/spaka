import { GripVertical } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type AgentAccount, type AgentStatus, accountConnected, orderedAccounts } from "../../shared/ipc";
import { Tip } from "../components/ui/tip";
import { spaka } from "../lib/bridge";
import { t } from "../lib/strings";
import { cn } from "../lib/utils";
import { moved, reorder } from "./account-order";
import { Group } from "./ui";

/**
 * Q808: the connected accounts in the order a new website takes them, each with
 * the default model it gives; dragged into order, or moved with the arrow keys
 * on its handle. Shown with two accounts or more, atop Settings › Accounts.
 */
export function AccountOrder({ status, order }: { status: AgentStatus; order: readonly AgentAccount[] }) {
  const a = t.settings.agent;
  const connected = orderedAccounts(order).filter((account) => accountConnected(status, account));
  const [dragged, setDragged] = useState<AgentAccount>();
  const [over, setOver] = useState<AgentAccount>();
  // Moved with the keys: its handle keeps the focus once the list is drawn again, and its place is said.
  const handles = useRef(new Map<AgentAccount, HTMLButtonElement>());
  // The account moved with the keys and the place it goes to, until the list shows it there.
  const [keyed, setKeyed] = useState<{ account: AgentAccount; at: number }>();
  const [said, setSaid] = useState("");
  const hint = useId();
  const arrived = keyed && connected.indexOf(keyed.account) === keyed.at ? keyed : undefined;
  useEffect(() => {
    if (!arrived) return;
    handles.current.get(arrived.account)?.focus();
    setSaid(a.orderMoved(t.accounts.names[arrived.account], arrived.at + 1, connected.length));
    setKeyed(undefined);
  }, [arrived, connected.length, a]);
  if (connected.length < 2) return null;
  const save = (next: AgentAccount[]) => void spaka.invoke("settings:set", { accountOrder: reorder(order, next) });
  const model = (account: AgentAccount) => {
    const models = status.models.filter((m) => m.account === account);
    return (models.find((m) => m.default) ?? models[0])?.name;
  };
  return (
    <Group title={a.order} caption={a.orderHelp} testid="settings-account-order">
      <ol aria-label={a.order} data-setting="account-order">
        {connected.map((account, index) => {
          const name = t.accounts.names[account];
          const shift = (by: -1 | 1) => {
            const to = connected[index + by];
            if (!to) return;
            setKeyed({ account, at: index + by });
            save(moved(connected, account, to));
          };
          return (
            <li
              key={account}
              data-testid="account-order-row"
              data-account={account}
              draggable
              onDragStart={(e) => {
                setDragged(account);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                setOver(account);
              }}
              onDragLeave={() => setOver((o) => (o === account ? undefined : o))}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged && dragged !== account) save(moved(connected, dragged, account));
                setDragged(undefined);
                setOver(undefined);
              }}
              onDragEnd={() => {
                setDragged(undefined);
                setOver(undefined);
              }}
              className={cn(
                "flex min-h-11 items-center gap-2.5 border-border border-b px-3 py-2 last:border-b-0",
                over === account && dragged !== account && "ring-2 ring-ring/40 ring-inset",
                dragged === account && "opacity-50",
              )}
            >
              <Tip text={a.orderDrag}>
                <button
                  type="button"
                  aria-label={a.orderHandle(name)}
                  aria-describedby={hint}
                  ref={(el) => {
                    if (el) handles.current.set(account, el);
                    else handles.current.delete(account);
                  }}
                  data-testid="account-order-handle"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      shift(e.key === "ArrowUp" ? -1 : 1);
                    }
                  }}
                  className="-ml-1 flex size-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/70 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
                >
                  <GripVertical className="size-3.5" aria-hidden="true" />
                </button>
              </Tip>
              <span className="w-4 shrink-0 text-[11px] text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[13px]">
                {name}
                {model(account) && <span className="text-muted-foreground"> · {model(account)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <span id={hint} className="sr-only">
        {a.orderDrag}
      </span>
      <span aria-live="polite" className="sr-only" data-testid="account-order-said">
        {said}
      </span>
    </Group>
  );
}
