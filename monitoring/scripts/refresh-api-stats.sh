#!/bin/bash
# One command to bring the API dashboard up to date. Run on the main server as "ubuntu":
#   bash ~/codingkeda/monitoring/scripts/refresh-api-stats.sh
# Then click refresh in Grafana.
set -e
if [ ! -f "$HOME/.codingkida-monitor.env" ]; then
  echo "Missing $HOME/.codingkida-monitor.env (see monitoring/README.md, Part 4)"; exit 1
fi
. "$HOME/.codingkida-monitor.env"
python3 "$(dirname "$0")/collect_api_stats.py"
echo "Done. Now click refresh in Grafana."
