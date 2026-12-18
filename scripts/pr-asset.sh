#!/usr/bin/env bash
# Upload an image to the orphan `pr-assets` branch and print a SHA-pinned raw URL
# for embedding in a PR body. Feature branches never carry screenshots, so main
# stays free of PNGs.
#
# Usage: scripts/pr-asset.sh <image> [name]
#   name defaults to the file's basename. The file lands at pr/<current-branch>/<name>.
set -euo pipefail

file="${1:-}"
[[ -n "$file" && -f "$file" ]] || { echo "usage: $0 <image> [name]" >&2; exit 2; }
case "$file" in
  *.png | *.jpg | *.jpeg | *.gif | *.webp) ;;
  *) echo "pr-asset: only png, jpg, gif or webp" >&2; exit 2 ;;
esac

repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
assets_branch="pr-assets"
branch="$(git rev-parse --abbrev-ref HEAD | tr '/' '-')"
name="${2:-$(basename "$file")}"
path="pr/${branch}/${name}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Create the orphan branch once: one README commit with no parents.
if ! gh api "repos/${repo}/git/ref/heads/${assets_branch}" >/dev/null 2>&1; then
  blob="$(gh api "repos/${repo}/git/blobs" -f encoding=utf-8 \
    -f content="Screenshots embedded in PR bodies. Uploaded by scripts/pr-asset.sh. Never merge this branch." --jq .sha)"
  jq -n --arg sha "$blob" '{tree: [{path: "README.md", mode: "100644", type: "blob", sha: $sha}]}' >"$tmp/tree.json"
  tree="$(gh api "repos/${repo}/git/trees" --input "$tmp/tree.json" --jq .sha)"
  commit="$(gh api "repos/${repo}/git/commits" -f message="chore: start pr-assets branch" -f tree="$tree" --jq .sha)"
  gh api "repos/${repo}/git/refs" -f ref="refs/heads/${assets_branch}" -f sha="$commit" >/dev/null
fi

# Replacing an existing file needs its blob sha.
existing="$(gh api "repos/${repo}/contents/${path}?ref=${assets_branch}" --jq '.sha // empty' 2>/dev/null || true)"
[[ "$existing" =~ ^[0-9a-f]{40}$ ]] || existing=""

base64 <"$file" | tr -d '\n' >"$tmp/content.b64"
jq -n --rawfile content "$tmp/content.b64" --arg message "chore: add ${path}" \
  --arg branch "$assets_branch" --arg sha "$existing" \
  '{message: $message, content: $content, branch: $branch} + (if $sha == "" then {} else {sha: $sha} end)' \
  >"$tmp/body.json"

sha="$(gh api -X PUT "repos/${repo}/contents/${path}" --input "$tmp/body.json" --jq .commit.sha)"
echo "https://raw.githubusercontent.com/${repo}/${sha}/${path}"
