# syntax=docker/dockerfile:1.7

# GisBuilder, self-hosted: the builder, an app library and published apps in
# one small Node.js image. See the "Self-hosting" section of the README.
#
# Optional sibling repositories, passed as named build contexts (compose.yaml
# does it for you):
#   converter-source  wab-to-gisbuilder          converts Web AppBuilder apps in the browser
#   service-source    wab-to-gisbuilder-service  import service image (target "import-service")
# Without them the image is built without importing.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /src

# Empty unless overridden with --build-context.
FROM scratch AS converter-source
FROM scratch AS service-source

FROM base AS build
COPY --from=converter-source / /src/wab-to-gisbuilder/
COPY --from=service-source / /src/wab-to-gisbuilder-service/
COPY . /src/gisbuilder/
WORKDIR /src/gisbuilder
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm --filter @ignaciofagian/gisbuilder-config build
# The converter is built before the builder, which bundles its Web Worker.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    if [ -f /src/wab-to-gisbuilder/package.json ]; then \
      cd /src/wab-to-gisbuilder && pnpm install --frozen-lockfile && pnpm build; \
    else \
      echo "wab-to-gisbuilder not provided: importing Web AppBuilder apps is disabled"; \
    fi
RUN pnpm --filter @ignaciofagian/gisbuilder-viewer --filter @ignaciofagian/gisbuilder-builder build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @ignaciofagian/gisbuilder-server deploy --prod --legacy /out/server && \
    pnpm --filter @ignaciofagian/gisbuilder-config deploy --prod --legacy /out/config

# The import service, for apps the browser cannot read (target "import-service").
FROM build AS service-build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    test -f /src/wab-to-gisbuilder-service/package.json || \
      (echo "Pass --build-context service-source=../wab-to-gisbuilder-service" && exit 1); \
    cd /src/wab-to-gisbuilder && pnpm prune --prod && \
    cd /src/wab-to-gisbuilder-service && pnpm install --frozen-lockfile && pnpm build && pnpm prune --prod

FROM node:${NODE_VERSION}-alpine AS import-service
ENV NODE_ENV=production
WORKDIR /src/wab-to-gisbuilder-service
COPY --from=build /out/config /src/gisbuilder/packages/config
COPY --from=service-build /src/wab-to-gisbuilder/package.json /src/wab-to-gisbuilder/
COPY --from=service-build /src/wab-to-gisbuilder/dist /src/wab-to-gisbuilder/dist
COPY --from=service-build /src/wab-to-gisbuilder/node_modules /src/wab-to-gisbuilder/node_modules
COPY --from=service-build /src/wab-to-gisbuilder-service/package.json ./
COPY --from=service-build /src/wab-to-gisbuilder-service/dist ./dist
COPY --from=service-build /src/wab-to-gisbuilder-service/node_modules ./node_modules
USER node
EXPOSE 5190
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:5190/health || exit 1
CMD ["node", "dist/main.js", "--host", "0.0.0.0", "--port", "5190"]

# Default target: the GisBuilder server.
FROM node:${NODE_VERSION}-alpine AS gisbuilder
ENV NODE_ENV=production \
    PORT=8080 \
    GISBUILDER_DATA_DIR=/data \
    GISBUILDER_BUILDER_DIR=/app/public/builder \
    GISBUILDER_VIEWER_DIR=/app/public/viewer
WORKDIR /app
COPY --from=build /out/server ./
COPY --from=build /src/gisbuilder/apps/builder/dist ./public/builder
COPY --from=build /src/gisbuilder/packages/viewer/dist ./public/viewer
RUN rm -rf ./public/viewer/apps ./public/builder/api && \
    mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "src/main.ts"]
