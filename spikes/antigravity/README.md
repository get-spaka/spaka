# Spike 6: Antigravity on a Google AI subscription

Throwaway code of spike 6 ([framing](../../docs/spikes/README.md#spike-6-antigravity-on-a-google-ai-subscription)), kept on this branch, never merged.

- `apps/desktop/src/main/agent/acp/`: the `AcpSession` (Antigravity over ACP), its JSON-RPC connection and Spaka's tools served over MCP on 127.0.0.1; switched on by `SPAKA_AGY` (the ACP server's path), with `SPAKA_AGY_HOME`, `SPAKA_AGY_INSTRUCTIONS` (append, rules, none) and `SPAKA_AGY_SANDBOX=1`.
- `e2e/agy-measure.e2e.ts`: measure.e2e.ts's three builds through it; `SPIKE6_MODEL`, `SPIKE6_EFFORT`, `SPIKE6_FROM`, `SPIKE6_BUILDS`, `SPIKE6_TAG`.
- Here, bare ACP probes run with Node outside the app: `hello.mjs` (initialize, sign in, a session), `prompt.mjs` (one timed turn), `usage.mjs` (`/usage`, the plan's quota), `escape.mjs` (the sandbox), `shoot.mjs` (screenshots), `log-hook.sh` (a hook that logs what it receives).
