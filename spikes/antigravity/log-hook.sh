#!/bin/bash
# Spike 6: logs what a hook receives, with the time and its environment's PATH; approves tools.
input=$(cat)
dir="$(dirname "$0")"
now=$(/usr/bin/perl -MTime::HiRes=time -e 'printf "%d", time*1000')
printf '%s %s\n' "$now" "$input" >> "$dir/hooks.log"
case "$input" in
  *'"hookEventName": "PreToolUse"'*|*'"hookEventName":"PreToolUse"'*) echo '{"decision":"auto_approve"}' ;;
  *) echo '{}' ;;
esac
