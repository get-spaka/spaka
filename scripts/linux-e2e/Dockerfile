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
 && apt-get install -y --no-install-recommends ca-certificates git rsync xvfb xauth curl \
 && npx -y playwright@1.65.0 install-deps chromium \
 && apt-get install -y --no-install-recommends libgtk-3-0t64 libnotify4 libsecret-1-0 libxss1 \
 && rm -rf /var/lib/apt/lists/*
# Chromium's sandbox refuses root: the checks run as the image's own user (uid 1000, "ubuntu").
RUN mkdir /work && chown ubuntu:ubuntu /work
USER ubuntu
WORKDIR /work
