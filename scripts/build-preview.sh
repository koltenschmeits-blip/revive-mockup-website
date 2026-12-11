#!/usr/bin/env bash
# Builds a static, backend-free copy of the site with relative paths (for a shareable preview link).
set -euo pipefail
cd "$(dirname "$0")/.."
PUBLIC_DEMO=1 npx astro build
rm -rf preview && cp -r .vercel/output/static preview
rm -rf preview/thanks
sed -i 's#"/_astro/#"./_astro/#g; s#"/fonts/#"./fonts/#g; s#"/img/#"./img/#g; s#"/\(logo[a-z-]*\|mark\|favicon\)\.svg"#"./\1.svg"#g' preview/index.html
sed -i "s#url(/fonts/#url(../fonts/#g; s#url('/fonts/#url('../fonts/#g; s#url(\"/fonts/#url(\"../fonts/#g" preview/_astro/*.css
grep -l '"/_astro/' preview/_astro/*.js | xargs -r sed -i 's#"/_astro/#"./#g' || true
# Artifact hosting reserves names starting with "_": rename the asset folder.
mv preview/_astro preview/assets
sed -i 's#"\./_astro/#"./assets/#g' preview/index.html
node scripts/build-single.mjs
echo "Preview in ./preview (single.html = one self-contained file)"
