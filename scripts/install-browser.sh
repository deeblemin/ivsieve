#!/usr/bin/env bash
# Installs a test browser on GitHub's machines, with the Ubuntu packages it needs: scripts/install-browser.sh webkit
# Ubuntu's package server is at times hundreds of times slower than usual (140 MB for WebKit took 11 minutes, not 5 seconds),
# which held up releases. So the packages are kept in ~/browser-packages, which ci.yml caches: when they are there, nothing
# is asked of the server. When they aren't, a server that is slow is given up for another.
set -euo pipefail
engine=$1
kept="$HOME/browser-packages"
apt() { sudo apt-get -y -q --no-install-recommends -o Dir::Cache::archives="$kept" "$@"; }

from_kept() { compgen -G "$kept/*.deb" > /dev/null && apt install --no-download "$kept"/*.deb; }

# Looks up what is missing and downloads it, within so many seconds. What did arrive is not downloaded again on the next try.
download() {
  sudo timeout "$1" apt-get -q update || return 1
  # Playwright lists what is missing one to a line, indented, and fails when anything is.
  missing=$(npx playwright install-deps --dry-run "$engine" | sed -n 's/^  \([a-z0-9][^ ]*\)$/\1/p') || true
  [ -z "$missing" ] && return 0
  # shellcheck disable=SC2086 -- one word for each package
  sudo timeout "$1" apt-get -y -q --no-install-recommends -o Dir::Cache::archives="$kept" --download-only install $missing
}

mkdir -p "$kept/partial"
if from_kept; then
  echo "Installed the packages kept from an earlier run."
else
  if ! download 60; then
    echo "Ubuntu's package server is slow or failing. Trying the next one."
    [ -f /etc/apt/apt-mirrors.txt ] && sudo sed -i '/azure/d' /etc/apt/apt-mirrors.txt
    download 240 || true # if this fails too, Playwright tries in its own way below
  fi
  from_kept || npx playwright install-deps "$engine"
fi
npx playwright install --only-shell "$engine"
