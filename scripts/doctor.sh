#!/usr/bin/env bash
# Checks that the studio's tools are installed. Safe to run any time.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
node "$ROOT/skills/video-kit/scripts/tools.mjs" check
