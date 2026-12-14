/**
 * A log as CI may keep it, where anyone can read it (Q818): without the values
 * of this run's keys and tokens, which the app was given with its environment.
 */
export function withoutSecrets(log: string, env: NodeJS.ProcessEnv = process.env): string {
  return Object.entries(env)
    .filter(([name, value]) => /TOKEN|KEY|SECRET|PASSWORD|CREDENTIAL/i.test(name) && (value?.length ?? 0) >= 8)
    .sort(([, a], [, b]) => b!.length - a!.length)
    .reduce((text, [name, value]) => text.split(value!).join(`[${name}]`), log);
}
