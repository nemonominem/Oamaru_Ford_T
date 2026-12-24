#!/bin/bash
# usage: mut.sh <name> <file-relative> <perl-expr>
set -u
BASE=/home/user/review-scratch/H/copy
M=/home/user/review-scratch/H/mut
rm -rf "$M"; cp -r "$BASE" "$M"
name="$1"; shift
while [ $# -ge 2 ]; do
  f="$1"; e="$2"; shift 2
  before=$(md5sum "$M/$f" | cut -d' ' -f1)
  perl -0pi -e "$e" "$M/$f"
  after=$(md5sum "$M/$f" | cut -d' ' -f1)
  [ "$before" = "$after" ] && echo "!! mutation did not change $f"
done
echo "== $name"
(cd "$M" && timeout 180 /root/.bun/bin/bun test tests/airborne.test.mjs 2>&1 | grep -E '^\(fail\)|pass$|fail$|AssertionError|error:|^\s+[0-9]+ (pass|fail)' | grep -v 'real traffic' | head -12)
