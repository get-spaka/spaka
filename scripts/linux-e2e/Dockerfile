# The Linux of CI's e2e-linux job, in a container: Ubuntu 24.04, Node 24,
# pnpm, xvfb, and the libraries and fonts Chromium (Electron) needs.
# Built and used by scripts/linux-e2e.sh.
FROM node:24-bookworm-slim AS node

FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
 && npm install -g corepack@latest && corepack enable
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates git rsync xvfb xauth curl xz-utils python3 procps \
 && npx -y playwright@1.65.0 install-deps chromium \
 && apt-get install -y --no-install-recommends libgtk-3-0t64 libnotify4 libsecret-1-0 libxss1 \
 && rm -rf /var/lib/apt/lists/*
# zig, which builds Spaka's sandbox (apps/desktop/scripts/build-linux-sandbox.mjs): CI's version.
RUN case "$(uname -m)" in \
      x86_64) sha=1cbe9df9f27e6b78d14ccbca43b6703a404ef79ef1c463de901d7f088d4e2026 ;; \
      aarch64) sha=9e8d11661d4ae3bd57702a3832781e23ad151dde5798e16a5ccd503f65234ff8 ;; \
    esac \
 && curl -fsSL -o /tmp/zig.tar.xz "https://ziglang.org/download/0.17.0/zig-$(uname -m)-linux-0.17.0.tar.xz" \
 && echo "$sha  /tmp/zig.tar.xz" | sha256sum -c - \
 && mkdir /opt/zig && tar -xJf /tmp/zig.tar.xz -C /opt/zig --strip-components=1 \
 && ln -s /opt/zig/zig /usr/local/bin/zig && rm /tmp/zig.tar.xz
# Chromium's sandbox refuses root: the checks run as the image's own user (uid 1000, "ubuntu").
RUN mkdir /work && chown ubuntu:ubuntu /work
USER ubuntu
WORKDIR /work
