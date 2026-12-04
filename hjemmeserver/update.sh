#!/bin/sh
# Kaldes af updater-containeren hvert 5. minut.
# Henter nye ændringer fra GitHub og genbygger Haulberegneren, hvis noget i hjemmeserver/ er ændret.
set -eu
cd "$REPO_DIR"
git config --global --add safe.directory "$REPO_DIR" 2>/dev/null || true
BR="${BRANCH:-main}"
git fetch -q origin "$BR"
OLD=$(git rev-parse HEAD)
NEW=$(git rev-parse "origin/$BR")
[ "$OLD" = "$NEW" ] && exit 0

CHANGED=$(git diff --name-only "$OLD" "$NEW" -- hjemmeserver/ || true)
git reset -q --hard "$NEW"          # .env, data/ og seed/state.json er ikke i git og røres ikke
# Behold din bruger som ejer af filerne, så du stadig selv kan bruge git i mappen
OWNER=$(stat -c '%u:%g' "$REPO_DIR")
chown -R "$OWNER" .git && git ls-files -z | xargs -0 chown "$OWNER" 2>/dev/null || true
MSG=$(git log -1 --format=%s "$NEW")
echo "$(date -Iseconds) Opdateret $OLD -> $NEW: $MSG"
[ -z "$CHANGED" ] && exit 0

cd "$REPO_DIR/hjemmeserver"
docker compose up -d --build haulberegner
docker image prune -f >/dev/null 2>&1 || true
if [ -n "${NTFY_URL:-}" ]; then
  wget -q -O /dev/null --header "Title: Haulberegner opdateret" --post-data "$MSG" "$NTFY_URL" || true
fi
# update.sh læses forfra hver gang, så ændringer i den virker med det samme.
# Kun ændringer i selve updater-afsnittet i docker-compose.yml kræver: docker compose up -d updater
