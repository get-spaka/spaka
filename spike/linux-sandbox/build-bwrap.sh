#!/usr/bin/env bash
# Builds bubblewrap from its pinned source, linked statically, into $1.
# Needs: meson, ninja, a C compiler, libcap-dev, curl, xz.
set -euo pipefail
out="$(mkdir -p "$1" && cd "$1" && pwd)"
version=0.13.1
sha256=0e85c8702248b8dd64144f594147553650cdd0e4c951690345faace79c217c4d
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
curl -fsSL -o source.tar.xz "https://github.com/containers/bubblewrap/releases/download/v$version/bubblewrap-$version.tar.xz"
echo "$sha256  source.tar.xz" | sha256sum -c -
mkdir source && tar -xJf source.tar.xz -C source --strip-components=1
meson setup build source --buildtype=release --prefer-static -Dc_link_args=-static \
  -Dselinux=disabled -Dman=disabled -Dtests=false -Dbash_completion=disabled -Dzsh_completion=disabled
ninja -C build
strip build/bwrap
cp build/bwrap "$out/bwrap"
cp source/COPYING "$out/COPYING.bubblewrap"
"$out/bwrap" --version
ls -l "$out/bwrap"
