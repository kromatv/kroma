# syntax=docker/dockerfile:1
#
# One image that runs the KROMA server: the Rust API + streaming server AND serves
# the built web SPA on the same port (same single-process model as the .spk).
#
# BUILD FROM THE REPO ROOT (the server include_str!s the shared locale catalogs
# under packages/, and the web SPA lives under clients/):
#     docker build -f server/Dockerfile -t kroma .
#
# `.git` is not in the build context, so the commit the admin page, the anonymous
# heartbeat and the web client's settings report comes from build arguments or not
# at all:
#     docker build -f server/Dockerfile \
#       --build-arg KROMA_GIT_HASH="$(git rev-parse --short HEAD)" \
#       --build-arg KROMA_GIT_HASH_FULL="$(git rev-parse HEAD)" \
#       --build-arg KROMA_GIT_BRANCH="$(git rev-parse --abbrev-ref HEAD)" \
#       --build-arg KROMA_GIT_REMOTE="$(git config --get remote.origin.url)" \
#       --build-arg KROMA_BUILD_DIRTY="$(test -z "$(git status --porcelain)" && echo 0 || echo 1)" \
#       -t kroma .
#
# Run: a data volume + media bind-mounts, KROMA_MEDIA_DIRS pointing at them.
# Mount media READ-WRITE if you use the built-in requests/downloads (the import
# step writes into the library); :ro is fine for a purely pre-existing library:
#     docker run -p 4040:4040 -v kroma-data:/data -v /media:/media \
#       -e KROMA_MEDIA_DIRS=/media ghcr.io/kromatv/kroma:latest
#
# Optional HTTPS (auto self-signed cert, off by default): publish 4443, set
# KROMA_HTTPS=1, and on the bridge network pass the host's real IP/DNS via
# KROMA_TLS_SANS (the container can't detect it). The cert persists in /data/tls.
#     docker run -p 4040:4040 -p 4443:4443 -v kroma-data:/data -v /media:/media \
#       -e KROMA_MEDIA_DIRS=/media -e KROMA_HTTPS=1 \
#       -e KROMA_TLS_SANS=192.168.1.50 ghcr.io/kromatv/kroma:latest

# ---- 1) Web SPA (node + bun) -----------------------------------------------
# Node base (not the bun-only image): `vite build` runs on `node`, and the
# TanStack Start prerender spawns a `node` render server, both absent from
# oven/bun. bun does the workspace install + runs the scripts.
FROM node:22-bookworm-slim AS web
RUN npm install -g bun@1.5.0
WORKDIR /app
COPY . .
# TanStack Start's SPA prerender spawns a render server on `localhost`; in a
# container node resolves that to IPv6 (::1) while the crawler connects to IPv4
# (127.0.0.1) -> ECONNREFUSED. Force IPv4 loopback so both agree.
RUN bun install --frozen-lockfile
ARG KROMA_GIT_HASH
ARG KROMA_GIT_HASH_FULL
ARG KROMA_GIT_BRANCH
ARG KROMA_GIT_REMOTE
ARG KROMA_BUILD_DIRTY
RUN NODE_OPTIONS=--dns-result-order=ipv4first bun run build:web
# → /app/clients/web/dist/client

# ---- 2) Rust server --------------------------------------------------------
FROM rust:1-trixie AS builder
WORKDIR /src
# rustup fetches the toolchain this file pins, whichever one the image carries.
COPY rust-toolchain.toml ./
# Warm the dependency cache before copying sources so a code-only change reuses it.
# The repo-root cargo config, BEFORE the warm-up build: it carries the
# LIBSQLITE3_FLAGS every binary that links SQLite is built with, and cargo finds
# it by walking up from /src/server. Missing here, the container would quietly
# get a differently-built SQLite than every other build of this tree.
COPY .cargo ./.cargo
COPY server/Cargo.toml server/Cargo.lock ./server/
# The workspace members must be present for cargo to resolve the dependency
# graph, otherwise the stub-main build below fails to solve.
COPY server/crates ./server/crates
# kroma-engine (a workspace member, so it's compiled by the warm-up build below)
# embeds files from packages/ at compile time: the shared locale catalogs
# (crates/kroma-engine/build.rs -> ../../../packages/core/src/locales/) and the
# email templates and logo (src/services/email/render.rs ->
# ../../../packages/core/assets/email/), so they must exist before this build.
# Copy just those trees here: they change rarely, so the expensive dependency
# cache stays warm; the rest of packages/ lands with the real sources below.
# `bun run ci embeds` fails the lint job when a crate embeds something these
# lines do not put in place.
COPY packages/core/src/locales ./packages/core/src/locales
COPY packages/core/assets ./packages/core/assets
WORKDIR /src/server
RUN mkdir -p src && echo 'fn main() {}' > src/main.rs \
    && cargo fetch --locked \
    && cargo build --locked --release \
    && rm -rf src
# Real sources: the server crate + the shared locale catalogs it include_str!s at
# compile time (crates/kroma-engine/src/i18n.rs -> ../../../packages/core/src/locales/*.json).
WORKDIR /src
COPY packages ./packages
COPY server ./server
WORKDIR /src/server
ARG KROMA_GIT_HASH
RUN touch src/main.rs && cargo build --locked --release
# → /src/server/target/release/kroma-server

# ---- 3) Runtime ------------------------------------------------------------
FROM debian:trixie-slim AS runtime
# ffmpeg = ffprobe (metadata) + remux/HLS; curl = TMDB lookups + artwork + the
# managed-cloudflared download; ca-certificates for outbound TLS. (openssl is
# vendored + statically linked into the binary, so no libssl runtime dep.)
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /src/server/target/release/kroma-server /usr/local/bin/kroma-server
COPY --from=web /app/clients/web/dist/client /app/web

# Defaults; override at runtime. Media dirs are intentionally unset (bind-mount +
# KROMA_MEDIA_DIRS / KROMA_MOVIES_DIRS / KROMA_SERIES_DIRS).
ENV KROMA_HOST=0.0.0.0 \
    KROMA_PORT=4040 \
    KROMA_DATA_DIR=/data \
    KROMA_WEB_DIR=/app/web \
    KROMA_INSTALL=docker

VOLUME ["/data"]
# 4040 = HTTP (always). 4443 = optional HTTPS listener (KROMA_HTTPS=1).
EXPOSE 4040 4443
ENTRYPOINT ["kroma-server"]
