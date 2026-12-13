#!/usr/bin/env bash
# Deploy the static build to ONE public S3 bucket (user decision 14 Dec 2026: the URL must carry the name, so no CloudFront).
#   bash scripts/deploy.sh            uses AWS profile "svarna-saboot"
#   PROFILE=other bash scripts/deploy.sh
# Live URL: https://svarna-saboot.s3.ap-south-1.amazonaws.com/index.html
# Every resource it creates is listed in DEPLOY.md with teardown commands. Stops at the first denied call.
set -euo pipefail
P="${PROFILE:-svarna-saboot}"
B="svarna-saboot"
R="ap-south-1"
A=(--profile "$P" --region "$R")

echo "== identity"
aws sts get-caller-identity "${A[@]}" --query Arn --output text

echo "== bucket"
if aws s3api head-bucket --bucket "$B" "${A[@]}" 2>/dev/null; then
  echo "bucket $B exists"
else
  aws s3api create-bucket --bucket "$B" "${A[@]}" --create-bucket-configuration LocationConstraint="$R" --output text
fi
# public READ of objects only: ACLs stay blocked, a bucket policy grants s3:GetObject to everyone
aws s3api put-public-access-block --bucket "$B" "${A[@]}" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=false,RestrictPublicBuckets=false
aws s3api put-bucket-policy --bucket "$B" "${A[@]}" --policy "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"PublicReadApp\",\"Effect\":\"Allow\",\"Principal\":\"*\",\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::$B/*\"}]}"

echo "== build"
npm run build
mkdir -p .cache
gzip -9 -c dist/vendor/opencv.js > .cache/opencv.js.gz

echo "== upload (explicit content types: Windows' guesses are unreliable)"
up() { # up <glob> <content-type> <cache-control>
  aws s3 cp dist "s3://$B" "${A[@]}" --recursive --exclude "*" --include "$1" --exclude "vendor/opencv.js" \
    --content-type "$2" --cache-control "$3" --only-show-errors
}
up "assets/*.js" "text/javascript; charset=utf-8" "public, max-age=31536000, immutable"
up "assets/*.css" "text/css; charset=utf-8" "public, max-age=31536000, immutable"
up "demo/*.jpg" "image/jpeg" "public, max-age=3600"
up "demo/*.json" "application/json" "no-cache"
up "icons/*.svg" "image/svg+xml" "public, max-age=3600"
up "manifest.webmanifest" "application/manifest+json" "no-cache"
up "sw.js" "text/javascript; charset=utf-8" "no-cache"
up "index.html" "text/html; charset=utf-8" "no-cache"
# S3 does not compress: upload OpenCV.js (13 MB) pre-gzipped
aws s3 cp .cache/opencv.js.gz "s3://$B/vendor/opencv.js" "${A[@]}" --content-encoding gzip \
  --content-type "text/javascript; charset=utf-8" --cache-control "public, max-age=86400" --only-show-errors
# remove files of older builds (hashed assets no longer in dist)
aws s3 sync dist "s3://$B" "${A[@]}" --delete --exclude "*" --include "assets/*" --dryrun | awk '/delete:/{print $3}' | while read -r u; do aws s3 rm "$u" "${A[@]}" --only-show-errors; done

echo "== live: https://$B.s3.$R.amazonaws.com/index.html"
