# The NestJS API. Build from the repository root:
#   docker build -f docker/api.Dockerfile --target demo .      with the embedded test tools, for compose.yaml
#   docker build -f docker/api.Dockerfile --target release .   production packages only, needs Supabase settings
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
ENV CI=true
WORKDIR /app
RUN npm install --global pnpm@11.10.0
# The manifests first, so a change in the code does not install every package again.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter "ev360-api..."
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter "ev360-api..." run build

FROM ${NODE_IMAGE} AS demo
WORKDIR /app
COPY --from=build --chown=node:node /app ./
# The demo runs the same SQL files as a hosted project.
COPY --chown=node:node supabase supabase
USER node
WORKDIR /app/apps/api
ENV NODE_ENV=development HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=30s --retries=12 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/v1/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]

FROM build AS production-packages
RUN rm -rf node_modules apps/api/node_modules packages/*/node_modules \
  && pnpm install --frozen-lockfile --prod --filter "ev360-api..."

FROM ${NODE_IMAGE} AS release
WORKDIR /app
COPY --from=production-packages --chown=node:node /app ./
USER node
WORKDIR /app/apps/api
ENV NODE_ENV=production EV360_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/v1/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
