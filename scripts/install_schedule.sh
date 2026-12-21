#!/bin/zsh
# Install (or reinstall) the daily 6:10 pm run:   zsh scripts/install_schedule.sh
# Remove it:                                      zsh scripts/install_schedule.sh --remove
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.npv.daily"
DEST="$HOME/Library/LaunchAgents/$LABEL.plist"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
if [[ "$1" == "--remove" ]]; then rm -f "$DEST"; echo "Daily NPV run removed."; exit 0; fi
mkdir -p "$HOME/Library/LaunchAgents"
sed "s|__PROJECT__|$PROJECT|g" "$PROJECT/launchd/$LABEL.plist" > "$DEST"
plutil -lint "$DEST" >/dev/null || { echo "plist is invalid"; exit 1; }
launchctl bootstrap "gui/$(id -u)" "$DEST" && echo "Daily NPV run installed: 6:10 pm every day ($DEST)"
