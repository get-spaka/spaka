#!/bin/sh
# The pre-push checks (scripts/pre-push.ts), with the lines Git gives on what the push sends.
exec node scripts/pre-push.ts "$@"
