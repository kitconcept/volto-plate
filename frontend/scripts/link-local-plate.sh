#!/usr/bin/env bash
# TEMPORARY, for local testing: installs @plone/plate from a checkout of Plone
# Aurora instead of npm, until it's released. Run it again after every change in
# the checkout.
#
#   scripts/link-local-plate.sh <path to the Aurora checkout>
#
# A plain `link:` to the checkout would resolve the dependencies of
# @plone/plate from Aurora's own node_modules, with React 19 and second copies
# of platejs and @plone/registry. So this packs the package as for a release,
# which also turns its `workspace:` and `catalog:` versions into real ones, and
# unpacks it in `.local-packages/`. The override in `package.json` installs it
# from there, with the dependencies of this workspace.
set -euo pipefail

aurora=$(cd "${1:?Usage: $0 <path to the Aurora checkout>}" && pwd)
frontend=$(cd "$(dirname "$0")/.." && pwd)
target="$frontend/.local-packages/plone-plate"
packed=$(mktemp -d)
trap 'rm -r "$packed"' EXIT

(cd "$aurora/packages/plate" && pnpm pack --pack-destination "$packed" >/dev/null)

if [ -d "$target" ]; then rm -r "$target"; fi
mkdir -p "$target"
tar xzf "$packed"/*.tgz -C "$target" --strip-components 1

cd "$frontend"
pnpm install
