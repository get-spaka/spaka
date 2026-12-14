#!/usr/bin/env bash
# Runs whole-app checks (e2e) on Linux, as CI's e2e-linux job does, in a
# Docker container: Ubuntu 24.04, under xvfb, on a screen of 1920×1080.
#
#   scripts/linux-e2e.sh e2e/shell.e2e.ts e2e/preview.e2e.ts   # those files
#   scripts/linux-e2e.sh                                       # every file
#   scripts/linux-e2e.sh --shell                               # a shell in the container
#   scripts/linux-e2e.sh --unit apps/desktop/src/main/agent/linux-sandbox.test.ts   # unit tests
#
# The checkout is copied into a volume of the container's own (spaka-e2e-linux-work),
# its node_modules installed there: the computer's own packages, built for its
# system, would not run. Only what changed is copied again on the next run.
# SPAKA_E2E_WORKERS (default 1) is passed through:
#   SPAKA_E2E_WORKERS=2 scripts/linux-e2e.sh e2e/shell.e2e.ts
# The checks' pictures stay in the volume, under /work/e2e/.runs.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image=spaka-e2e-linux

docker build -q -t "$image" "$root/scripts/linux-e2e" >/dev/null

interactive=()
if [ "${1:-}" = "--shell" ]; then
  shift
  interactive=(-it)
  command='exec bash'
elif [ "${1:-}" = "--unit" ]; then
  shift
  command='pnpm exec vitest run "$@"'
else
  command='xvfb-run -a --server-args="-screen 0 1920x1080x24" pnpm exec vitest run --config e2e/vitest.config.ts --exclude "**/packaged.e2e.ts" "$@"'
fi

# Moderate on a computer someone works on: two processors, three gigabytes.
# --init: xvfb-run, as the container's first process, would wait for its
# screen for ever.
# The three options let the container make namespaces, and mount a /proc in them, as a computer does:
# Spaka's sandbox needs both (ADR 0025).
docker run --rm --init ${interactive[@]+"${interactive[@]}"} \
  --cpus "${SPAKA_LINUX_CPUS:-2}" --memory "${SPAKA_LINUX_MEMORY:-3g}" --shm-size 1g \
  --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined \
  -v "$root:/src:ro" \
  -v spaka-e2e-linux-work:/work \
  -v spaka-e2e-linux-home:/home/ubuntu \
  -e CI=1 -e SPAKA_E2E_WORKERS="${SPAKA_E2E_WORKERS:-1}" \
  "$image" bash -c '
set -euo pipefail
rsync -a --delete \
  --exclude node_modules --exclude .git --exclude /.cache --exclude /e2e/.runs \
  --exclude /apps/desktop/out --exclude /apps/desktop/dist \
  /src/ /work/
pnpm install --frozen-lockfile --reporter=silent
pnpm --filter @spaka/desktop build >/dev/null
pnpm background-electron >/dev/null
'"$command" linux-e2e "$@"
