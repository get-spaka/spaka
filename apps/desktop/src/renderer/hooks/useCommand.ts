// The menus' items and their shortcuts (Q335), done where their buttons are:
// the component that has the buttons says what each command does, while it is
// on screen.
import { useEffect, useRef } from "react";
import type { Command } from "../../shared/shortcuts";
import { spaka } from "../lib/bridge";

export function useCommands(run: Partial<Record<Command, () => void>>) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    shown.add(latest);
    const off = spaka.on("menu:command", (command) => latest.current[command]?.());
    return () => {
      shown.delete(latest);
      off();
    };
  }, []);
}

/** The commands' handlers on screen, for runCommand. */
const shown = new Set<{ current: Partial<Record<Command, () => void>> }>();

/** Does a command as its menu item would, from the interface itself (the Publish dialog opening the Content tab). */
export function runCommand(command: Command) {
  for (const handlers of shown) handlers.current[command]?.();
}
