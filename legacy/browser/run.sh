#!/bin/sh
# Run the browser suite in a disposable directory with an isolated SQLite database.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
sandbox=$(mktemp -d)
mkdir "$sandbox/work"
cd "$here/../local"
sh package.sh
HOST=127.0.0.1 PORT=3111 DB="$sandbox/store.sqlite" node server.js >"$sandbox/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
cd "$sandbox"
echo "Browser test output in $sandbox/work"
sleep 1
kill -0 "$server"
grep -q 'OneCommerce ready' server.log
python3 "$here/qa.py"
python3 "$here/checkui.py" 390 1024 1280 1366 1440
python3 "$here/verify.py"
