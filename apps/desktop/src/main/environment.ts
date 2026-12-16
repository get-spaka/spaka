// How this run of the app was started. Read once, before the app is ready.
import { homedir } from "node:os";
import { join } from "node:path";
import type { CheckUrls } from "./agent/account-trouble";

export type Environment = {
  /**
   * Background mode, for automated checks: the window is never shown, the app
   * has no Dock icon and never takes the keyboard focus. Launch it with the
   * agent-app copy of Electron (scripts/background-electron.ts) so that macOS
   * never activates it, even for the instant before the Dock icon is hidden.
   */
  background: boolean;
  /**
   * The window shown without taking the focus: the development run restarts
   * the app at each change of the main process, behind what the maker is doing.
   */
  showInactive: boolean;
  /** Where the app keeps its own data. Overridden by checks, to stay away from the maker's. */
  dataDir: string | undefined;
  /** Where new projects are created. */
  projectsDir: string;
  /**
   * The agent's configuration folder (its sign-in and conversations), when not
   * the one in the app's data: checks with the real agent share one folder
   * signed in once, while their app data stays temporary.
   */
  agentConfigDir: string | undefined;
  /**
   * A check of a Linux computer without a keyring (SPAKA_NO_KEYRING): in background mode, the system's
   * vault answers as Chromium's built-in key does, and Spaka's own key seals the secrets (Q820).
   */
  noKeyring: boolean;
  /**
   * A check of a computer where Spaka's sandbox does not start (SPAKA_SANDBOX_REFUSES, the sandbox's words):
   * in background mode, on every system, the interface hears that it failed, at start-up and at each check (Q819).
   */
  sandboxRefuses: string | undefined;
  /** A recorded agent stream to play back instead of running the agent. */
  agentReplay: string | undefined;
  /** How much faster than recorded a playback runs. */
  agentReplaySpeed: number;
  /** A folder of made-up images the image search answers with, for the checks. */
  imagesFixture: string | undefined;
  /** Images generated as plain colors, no account asked, for the checks (generate_image, Q423). */
  imagesGenerated: boolean;
  /** Recorded answers of npm's registry, its download counts, OSV and deps.dev, by address, for the checks of packages. */
  packagesFixture: string | undefined;
  /** Spaka's hosting API, when not api.spaka.app: a local wrangler dev, or a check's fake. */
  hostingApi: string | undefined;
  /**
   * Where the OpenAI and Gemini keys are checked (Q776): "off" checks none, an
   * address a check's fake answering /openai/v1/models and /gemini/v1beta/models
   * (SPAKA_ACCOUNT_CHECKS); the providers otherwise.
   */
  accountChecks: "off" | CheckUrls | undefined;
  /** github.com and its API, when a check's fake stands for them (SPAKA_GITHUB, both at one address). */
  github: string | undefined;
  /**
   * How long a second of GitHub's waits lasts (the device flow's polls, the install's, the build's, the pause
   * between writes), in a check whose fake GitHub answers at once (SPAKA_GITHUB_SECOND_MS).
   */
  githubSecondMs: number | undefined;
  /** Where to record the agent's stream, to play it back in later checks. */
  agentRecord: string | undefined;
  /** Recorded replies of a model of Spaka's own harness, played back instead of asking it (pi/replay.ts). */
  piReplay: string | undefined;
  /** Where to record the replies of the harness's models. */
  piRecord: string | undefined;
  /**
   * Where Spaka's templates are published (Q560): the app then reads their
   * catalogue and downloads them, as a packaged app does from
   * templates.spaka.app; unset in development, where they are read from the
   * repository's folder.
   */
  templatesUrl: string | undefined;
  /** The catalogue and pictures shipped with the app, when not its own: checks start with none. */
  templatesSnapshot: string | undefined;
  /** Checks: the anonymous statistics written to this file, one event a line, instead of sent. */
  statsLog: string | undefined;
  /** Checks: the name a model gives a new website (Q407), instead of asking one; none while the agent is replayed. */
  nameReply: string | undefined;
  /**
   * Checks: how many milliseconds a minute of the websites' scheduled tasks
   * lasts in the preview (Q705), so that a check sees a task run by itself
   * without waiting for the clock's next minute; unset, a real minute.
   */
  taskMinuteMs: number | undefined;
};

/**
 * `documents` is the system's Documents folder, where it really is (on
 * Windows, OneDrive may have moved it).
 */
export function readEnvironment(
  env: NodeJS.ProcessEnv = process.env,
  documents: string = join(homedir(), "Documents"),
): Environment {
  return {
    background: env.SPAKA_BACKGROUND === "1",
    showInactive: env.SPAKA_SHOW_INACTIVE === "1",
    dataDir: env.SPAKA_DATA_DIR || undefined,
    projectsDir: env.SPAKA_PROJECTS_DIR || join(documents, "Spaka"),
    agentConfigDir: env.SPAKA_AGENT_CONFIG_DIR || undefined,
    // Background mode alone: a real launch never seals the maker's secrets a check's way.
    noKeyring: env.SPAKA_BACKGROUND === "1" && env.SPAKA_NO_KEYRING === "1",
    sandboxRefuses: env.SPAKA_SANDBOX_REFUSES || undefined,
    agentReplay: env.SPAKA_AGENT_REPLAY || undefined,
    agentReplaySpeed: Number(env.SPAKA_AGENT_REPLAY_SPEED) || 4,
    imagesFixture: env.SPAKA_IMAGES_FIXTURE || undefined,
    imagesGenerated: env.SPAKA_IMAGES_GENERATED === "1",
    packagesFixture: env.SPAKA_PACKAGES_FIXTURE || undefined,
    hostingApi: env.SPAKA_HOSTING_API || undefined,
    accountChecks:
      env.SPAKA_ACCOUNT_CHECKS === "off"
        ? "off"
        : env.SPAKA_ACCOUNT_CHECKS
          ? {
              openai: `${env.SPAKA_ACCOUNT_CHECKS}/openai/v1/models`,
              gemini: `${env.SPAKA_ACCOUNT_CHECKS}/gemini/v1beta/models`,
              openrouter: `${env.SPAKA_ACCOUNT_CHECKS}/openrouter/api/v1/key`,
              mistral: `${env.SPAKA_ACCOUNT_CHECKS}/mistral/v1/models`,
            }
          : undefined,
    github: env.SPAKA_GITHUB || undefined,
    githubSecondMs: Number(env.SPAKA_GITHUB_SECOND_MS) || undefined,
    statsLog: env.SPAKA_STATS_LOG || undefined,
    agentRecord: env.SPAKA_AGENT_RECORD || undefined,
    piReplay: env.SPAKA_PI_REPLAY || undefined,
    piRecord: env.SPAKA_PI_RECORD || undefined,
    templatesUrl: env.SPAKA_TEMPLATES_URL || undefined,
    templatesSnapshot: env.SPAKA_TEMPLATES_SNAPSHOT || undefined,
    nameReply: env.SPAKA_NAME_REPLY || undefined,
    taskMinuteMs: Number(env.SPAKA_TASK_MINUTE_MS) || undefined,
  };
}
