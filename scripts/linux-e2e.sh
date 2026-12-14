#!/usr/bin/env bash
# Runs whole-app checks (e2e) on Linux, as CI's e2e-linux job does, in a
# Docker container: Ubuntu 24.04, under xvfb, on a screen of 1920×1080.
#
#   scripts/linux-e2e.sh e2e/shell.e2e.ts e2e/preview.e2e.ts   # those files
#   scripts/linux-e2e.sh                                       # every file
#   scripts/linux-e2e.sh --shell                               # a shell in the container
#   scripts/linux-e2e.sh --unit apps/desktop/src/main/agent/linux-sandbox.test.ts   # unit tests
#
#   scripts/linux-e2e.sh --slow e2e/shell.e2e.ts               # as on a bad runner, before any of them
#
# --slow makes a runner at its worst: a fraction of a processor, and the whole
# container frozen for a few seconds now and then, as a runner's machine is at
# times. What passes there waits for what happens, not for a time. The freezes
# follow SPAKA_SLOW_SEED (default 1), so that a run can be made again.
#
# The checkout is copied into a volume of the container's own (spaka-e2e-linux-work),
# its node_modules installed there: the computer's own packages, built for its
# system, would not run. Only what changed is copied again on the next run.
# SPAKA_E2E_WORKERS (default 1) is passed through:
#   SPAKA_E2E_WORKERS=2 scripts/linux-e2e.sh e2e/shell.e2e.ts
# The checks' pictures and the logs of those that failed stay in the volume, under /work/e2e/.runs;
# SPAKA_E2E_RUNS=<folder> copies them there once the checks have ended.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image=spaka-e2e-linux

docker build -q -t "$image" "$root/scripts/linux-e2e" >/dev/null
# Docker's disk is shared with every other container of the machine: one filled up stops their databases.
free_mb=$(docker run --rm --entrypoint df "$image" -Pm / | awk 'NR == 2 { print $4 }')
if [ "$free_mb" -lt "${SPAKA_DOCKER_FREE_MB:-8000}" ]; then
  echo "Docker's disk has ${free_mb} MB left, and these checks take about 5000: make room first (docker system df)." >&2
  exit 1
fi

slow=
if [ "${1:-}" = "--slow" ]; then
  shift
  slow=1
fi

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
name="spaka-e2e-linux-$$"
if [ -n "$slow" ]; then
  count=$(mktemp)
  # Frozen from outside: nothing in the container runs meanwhile, and its clock goes on.
  (
    RANDOM=${SPAKA_SLOW_SEED:-1}
    trap 'docker unpause "$name" >/dev/null 2>&1; exit 0' TERM
    # Not while the app is built: the checks alone are to be slowed.
    until docker exec "$name" test -e /tmp/checks-started 2>/dev/null; do sleep 1; done
    docker update --cpus "${SPAKA_SLOW_CPUS:-0.25}" "$name" >/dev/null
    frozen=0
    while sleep $((8 + RANDOM % 15)); do
      if ! said=$(docker pause "$name" 2>&1); then
        # The checks have ended, or the machine can't be frozen: then they run at their usual pace, which is to be known.
        if docker exec "$name" true 2>/dev/null; then echo "linux-e2e: the container could not be frozen: $said" >&2; fi
        exit 0
      fi
      sleep $((2 + RANDOM % 7))
      docker unpause "$name" >/dev/null 2>&1 || exit 0
      frozen=$((frozen + 1))
      echo "$frozen" >"$count"
    done
  ) &
  freezer=$!
  trap 'kill "$freezer" 2>/dev/null || true; wait "$freezer" 2>/dev/null || true
    n=$(cat "$count"); rm -f "$count"; echo "linux-e2e: the machine was frozen ${n:-0} times"' EXIT
fi
status=0
docker run --rm --init --name "$name" ${interactive[@]+"${interactive[@]}"} \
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
touch /tmp/checks-started
'"$command" linux-e2e "$@" || status=$?
if [ -n "${SPAKA_E2E_RUNS:-}" ]; then
  mkdir -p "$SPAKA_E2E_RUNS"
  docker run --rm -v spaka-e2e-linux-work:/work:ro "$image" tar -C /work/e2e -cf - .runs | tar -C "$SPAKA_E2E_RUNS" --strip-components 1 -xf - || true
fi
exit "$status"
