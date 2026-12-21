#!/bin/zsh
# Daily NPV run, started by launchd (launchd/com.npv.daily.plist) at 6:10 pm Melbourne time,
# a few minutes after the NBA projections run. Logs go to logs/.
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export LANG="en_AU.UTF-8"
cd "$PROJECT" || { osascript -e 'display notification "Could not open the project folder" with title "NPV: run failed"'; exit 1; }
mkdir -p logs
# caffeinate keeps the Mac awake until the run finishes (downloads stall while it sleeps)
caffeinate -is Rscript run_pipeline.R >> "logs/launchd_$(date +%Y-%m).log" 2>&1 \
  || osascript -e 'display notification "See logs/ in the NBA NPV folder" with title "NPV: run failed"'
