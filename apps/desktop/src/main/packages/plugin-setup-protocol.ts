// What Spaka and a plugin's setup process say to each other (Q663).

/** What Spaka asks: the module's state, or an action then its state. */
export type SetupCall = {
  type: "call";
  call: "state" | "act";
  action?: string;
  /** The setup module's absolute path. */
  module: string;
  /** The plugin's secrets, those kept from the server too. */
  secrets: Record<string, string>;
  /** The plugin's settings, by name. */
  settings: Record<string, string>;
  /** The website: its published domain, and where it is published (spaka, github, …; none when it is not). */
  site: { domain?: string; host?: string };
  /** Whether Spaka can set DNS records under the website's name (Spaka's hosting). */
  dns: boolean;
  /** What the plugin kept for this website. */
  store: Record<string, unknown>;
};

/** Spaka's answer to what the process asked. */
export type SetupReply = { type: "answer"; id: number; value?: unknown; error?: string };

/** What the process sends: ready, a question, a line it printed, its result. */
export type SetupMessage =
  | { type: "ready" }
  | { type: "ask"; id: number; op: "dns" | "dns-get" | "store"; value?: unknown }
  | { type: "console"; text: string }
  | { type: "done"; value: unknown }
  | { type: "failed"; message: string };
