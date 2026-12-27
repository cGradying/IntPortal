#!/usr/bin/env bash
# Build the website's lanyard (crates/intportal-lanyard) to WebAssembly and put it beside the part of the page that uses
# it. The file is in git, so the site builds without Rust: run this after a change to the crate.
# One-time setup: rustup target add wasm32-unknown-unknown
set -euo pipefail
cd "$(dirname "$0")/.."
# It needs little memory: 32 KB of stack, not the usual megabyte.
cargo rustc -q -p intportal-lanyard --crate-type cdylib --target wasm32-unknown-unknown --release -- -C link-arg=-zstack-size=32768
cp "${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/intportal_lanyard.wasm" site/src/lib/card/lanyard.wasm
