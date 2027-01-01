#!/usr/bin/env bash
# Builds Tectonic with our changes: bash latex/build.sh <folder with the source> <target of Rust>
# The result is <folder>/target/<target>/release/tectonic, and the licences of its parts in <folder>/licences.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
source=$1 target=$2
python "$here/change_tectonic.py" "$source"
cd "$source"
if [[ $target == *windows* ]]; then
  export RUSTFLAGS=-Ctarget-feature=+crt-static VCPKGRS_TRIPLET=x64-windows-static-release VCPKG_DEFAULT_HOST_TRIPLET=x64-windows-static-release
fi
rustup target add "$target"
cargo install --locked cargo-vcpkg
cargo vcpkg -v build --target "$target"
export TECTONIC_DEP_BACKEND=vcpkg VCPKG_ROOT="$PWD/target/vcpkg"
# Always the same set of LaTeX files: TeX Live 2022 as Tectonic gives it out.
export TECTONIC_BUNDLE_LOCKED=https://data1b.fullyjustified.net/tlextras-2022.0r0.tar
cargo build --release --locked --target "$target"

mkdir -p licences/libraries licences/rust
cp LICENSE licences/Tectonic.txt
for file in target/vcpkg/installed/*/share/*/copyright; do cp "$file" "licences/libraries/$(basename "$(dirname "$file")").txt"; done
cargo metadata --format-version 1 --locked --filter-platform "$target" | python "$here/rust_licences.py" licences/rust
