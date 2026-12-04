// What the website's settings show of its plugins, each in a page of its own
// (Q661): their secrets, those kept from the server too (Q662), their
// settings (Q664) and their state, read by running their setup module (Q663)
// with what it needs, the DNS records under the website's name on Spaka's
// hosting among them (Q665). And the values the website's server modules
// read: its secrets but those kept from them, and its plugins' settings.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PackageInfo, PluginRecord, PluginSetupState } from "../../shared/ipc";
import { readPublishState } from "../publish/state";
import type { SiteSecrets } from "../secrets/site-secrets";
import { pluginSettings, setPluginSetting, settingValues } from "./plugin-settings";
import { runSetup } from "./plugin-setup";
import { installedPlugin, keptFromServer, type Plugin, pluginDir, requiredSecrets } from "./plugins";

export type SiteProject = { id: string; path: string; siteUrl?: string };

export type PluginPagesDeps = {
  secrets: SiteSecrets;
  /** The project's data in Spaka's, where its publish state and what its plugins keep are. */
  dataFor: (projectId: string) => string;
  /** out/hosts/plugin-setup.mjs. */
  setupHost: string;
  executable?: string;
  /** Spaka's hosting, for the DNS records under a website's name. */
  hosting?: {
    dnsRecords(site: string): Promise<PluginRecord[]>;
    setDnsRecords(site: string, owner: string, records: PluginRecord[]): Promise<PluginRecord[]>;
  };
  /** A line a setup module printed, for Spaka's log. */
  onLine?: (plugin: string, text: string) => void;
};

/** What a plugin keeps for a website, and its state when last read: in the project's data, plugins.json. */
type Memory = Record<string, { store?: Record<string, unknown>; last?: PluginSetupState }>;

/** The website's published domain, from its address: none until it has one. */
export function siteDomain(project: SiteProject): string | undefined {
  try {
    return project.siteUrl ? new URL(project.siteUrl).hostname || undefined : undefined;
  } catch {
    return undefined;
  }
}

export function pluginPages(deps: PluginPagesDeps) {
  const memoryFile = (projectId: string) => join(deps.dataFor(projectId), "plugins.json");
  const memory = (projectId: string): Memory => {
    try {
      const raw = JSON.parse(readFileSync(memoryFile(projectId), "utf8"));
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  };
  const remember = (projectId: string, plugin: string, change: Memory[string]) => {
    const all = memory(projectId);
    all[plugin] = { ...all[plugin], ...change };
    writeFileSync(memoryFile(projectId), JSON.stringify(all));
  };

  /** Where the website is published: the host's id, and its name there on Spaka's hosting. */
  const placeOf = (project: SiteProject) => readPublishState(deps.dataFor(project.id)).deployment?.place;

  /** A plugin's state without a setup module, or before its setup can run: its required secrets. */
  const ownState = (project: SiteProject, plugin: Plugin): PluginSetupState => {
    const missing = requiredSecrets(plugin).filter((s) => !deps.secrets.has(project.id, s.name));
    return {
      state: missing.length ? "missing" : "ready",
      rows: missing.map((s) => ({ label: `${s.name} is missing`, detail: s.purpose, state: "missing" as const })),
      at: new Date().toISOString(),
    };
  };

  const plugin = (project: SiteProject, name: string) => {
    const found = installedPlugin(project.path, name);
    if (!found) throw new Error(`${name} is not one of this website's plugins.`);
    return found;
  };

  const run = async (project: SiteProject, name: string, call: "state" | "act", action?: string) => {
    const found = plugin(project, name);
    if (!found.setup) return ownState(project, found);
    const domain = siteDomain(project);
    const place = placeOf(project);
    // Records under the website's name, on Spaka's hosting alone, the plugin the owner of its own (Q665).
    const onSpaka = place?.service === "spaka" && !!deps.hosting && domain === `${place.id}.spaka.page`;
    const values = deps.secrets.values(project.id);
    const secrets = Object.fromEntries(
      found.secrets.flatMap((s) => (values[s.name] !== undefined ? [[s.name, values[s.name]!]] : [])),
    );
    const settings = Object.fromEntries(
      pluginSettings(project.path, found, domain).flatMap((s) => (s.value !== undefined ? [[s.name, s.value]] : [])),
    );
    const state = await runSetup({
      ...(deps.executable ? { executable: deps.executable } : {}),
      hostFile: deps.setupHost,
      module: join(pluginDir(project.path, name), found.setup),
      readable: [join(project.path, "node_modules")],
      call,
      ...(action !== undefined ? { action } : {}),
      secrets,
      settings,
      site: { ...(domain ? { domain } : {}), ...(place ? { host: place.service } : {}) },
      store: memory(project.id)[name]?.store ?? {},
      saveStore: (store) => remember(project.id, name, { store }),
      ...(onSpaka && deps.hosting && place
        ? {
            dns: {
              get: () => deps.hosting!.dnsRecords(place.id),
              set: (records: PluginRecord[]) => deps.hosting!.setDnsRecords(place.id, name, records),
            },
          }
        : {}),
      onLine: (text) => deps.onLine?.(name, text),
    }).catch(
      (error): PluginSetupState => ({
        state: "failed",
        rows: [
          {
            label: "Its setup failed",
            detail: error instanceof Error ? error.message : String(error),
            state: "failed",
          },
        ],
        at: new Date().toISOString(),
      }),
    );
    remember(project.id, name, { last: state });
    return state;
  };

  return {
    /**
     * The values the website's server modules read (Q501, Q662, Q664): its plugins' settings, its secrets but
     * those kept from them. `domain` is where it is being published, before it has an address of its own.
     */
    serverValues(project: SiteProject, domain = siteDomain(project)): Record<string, string> {
      return {
        ...settingValues(project.path, domain),
        ...deps.secrets.values(project.id, keptFromServer(project.path)),
      };
    },

    /** A package as the settings list it, its plugin's secrets, settings and last state filled in. */
    filled(project: SiteProject, info: PackageInfo): PackageInfo {
      if (!info.plugin) return info;
      const found = installedPlugin(project.path, info.name);
      const listed = new Map(deps.secrets.list(project.id, project.path).map((s) => [s.name, s]));
      const last = memory(project.id)[info.name]?.last;
      return {
        ...info,
        plugin: {
          ...info.plugin,
          secrets: info.plugin.secrets.map((s) => {
            const kept = listed.get(s.name);
            return { ...s, set: !!kept?.set, ...(kept?.at ? { at: kept.at } : {}) };
          }),
          ...(found?.settings ? { settings: pluginSettings(project.path, found, siteDomain(project)) } : {}),
          ...(found?.setup && last ? { last } : {}),
        },
      };
    },

    state: (project: SiteProject, name: string) => run(project, name, "state"),
    act: (project: SiteProject, name: string, action: string) => run(project, name, "act", action),
    setSetting(project: SiteProject, name: string, setting: string, value: string) {
      setPluginSetting(project.path, plugin(project, name), setting, value);
    },
  };
}
