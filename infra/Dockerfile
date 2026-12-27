# NODE_VERSION
FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS node

FROM gcr.io/distroless/nodejs26:nonroot@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661 AS runtime
# NODE_VERSION

FROM node AS pnpm

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN mkdir -p /opt/app
WORKDIR /opt/app

COPY package.json ./

# "Pin versions in npm": pinned by packageManager in package.json
# hadolint ignore=DL3016
RUN npm install --global "$(node -p 'require("./package.json").packageManager.split("+")[0]')"

FROM pnpm AS migrate-deps

COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ./patches/ ./patches/
COPY ./packages/migrate/package.json ./packages/migrate/

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod --filter=@nihalgonsalves/expenses-migrate

WORKDIR /opt/app/packages/migrate

COPY ./packages/migrate/ ./
COPY ./packages/backend/prisma/ ./prisma/
RUN node prisma.mjs contract emit

FROM runtime AS migrate

WORKDIR /opt/app/packages/migrate

COPY --from=migrate-deps /opt/app/node_modules/ /opt/app/node_modules/
COPY --from=migrate-deps /opt/app/packages/migrate/ ./
COPY ./packages/backend/migrations/ ./migrations/

CMD ["prisma.mjs", "db", "migrate", "--no-advance-ref"]

FROM pnpm AS deps

COPY ./packages/frontend/package.json ./packages/frontend/
COPY ./packages/backend/package.json ./packages/backend/
COPY ./packages/shared/package.json ./packages/shared/
COPY ./packages/e2e/package.json ./packages/e2e/
COPY ./pnpm-lock.yaml .
COPY ./pnpm-workspace.yaml .
COPY ./patches/ ./patches/

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Used by compose.dev.yml, which keeps the source up to date with bind mounts and
# watch mode
FROM deps AS dev

# "Pin versions in apt-get install"
# hadolint ignore=DL3008
RUN apt-get update \
    && apt-get install --yes --no-install-recommends socat \
    && rm -rf /var/lib/apt/lists/*

COPY ./tsconfig.json ./tsconfig.base.json ./
COPY ./packages/frontend/ ./packages/frontend/
COPY ./packages/backend/ ./packages/backend/
COPY ./packages/shared/ ./packages/shared/

FROM deps AS builder

COPY ./tsconfig.json ./tsconfig.base.json ./
COPY ./packages/frontend/ ./packages/frontend/
COPY ./packages/backend/ ./packages/backend/
COPY ./packages/shared/ ./packages/shared/
COPY ./packages/e2e/ ./packages/e2e/

WORKDIR /opt/app/packages/backend
RUN pnpm db:generate

WORKDIR /opt/app/packages/frontend

ARG VITE_ENV_NAME=production
ARG VITE_GIT_COMMIT_SHA
ARG VITE_SENTRY_DSN

ENV VITE_ENV_NAME=${VITE_ENV_NAME}
ENV VITE_GIT_COMMIT_SHA=${VITE_GIT_COMMIT_SHA}
ENV VITE_SENTRY_DSN=${VITE_SENTRY_DSN}

RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN \
    --mount=type=secret,id=SENTRY_ORG \
    --mount=type=secret,id=SENTRY_PROJECT \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/SENTRY_AUTH_TOKEN 2>/dev/null || true)" \
    SENTRY_ORG="$(cat /run/secrets/SENTRY_ORG 2>/dev/null || true)" \
    SENTRY_PROJECT="$(cat /run/secrets/SENTRY_PROJECT 2>/dev/null || true)" \
    pnpm build:vite

FROM runtime

WORKDIR /app

COPY --from=builder /opt/app/packages/frontend/.output/ ./

ENV NODE_ENV=production

ENV NODE_OPTIONS="--permission --allow-fs-read=/app --allow-net"

# Read at runtime by instrument.server.mjs
ARG VITE_ENV_NAME=production
ARG VITE_GIT_COMMIT_SHA
ARG VITE_SENTRY_DSN
ENV VITE_ENV_NAME=${VITE_ENV_NAME}
ENV VITE_GIT_COMMIT_SHA=${VITE_GIT_COMMIT_SHA}
ENV VITE_SENTRY_DSN=${VITE_SENTRY_DSN}

EXPOSE 3000

CMD ["--enable-source-maps", "--no-experimental-webstorage", "--import", "./server/instrument.server.mjs", "./server/index.mjs"]
