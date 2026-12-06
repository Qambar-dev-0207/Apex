#!/usr/bin/env bash
# Asciinema recording script for the APEX Armory HUD offline demo.
# Usage: asciinema rec apex-hud-demo.cast -c "./docs/demo_tui.sh"

set -euo pipefail

echo "=== Step 1: Preview all 18 Armory HUD pixel mascot states ==="
python -m src.ui.pixel.preview --once

echo ""
echo "=== Step 2: Launch APEX Armory HUD against offline simulator (12s @ 1.5x) ==="
sleep 1
python -m src.ui.dev.simulator --duration 12 --speed 1.5
