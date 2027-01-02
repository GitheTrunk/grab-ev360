# The React app behind nginx. Build from the repository root:
#   docker build -f docker/web.Dockerfile --target demo .      talks to the demo API in compose.yaml
#   docker build -f docker/web.Dockerfile --target release --build-arg VITE_API_URL=https://... .
ARG NODE_IMAGE=node:24-bookworm-slim
ARG NGINX_IMAGE=nginx:1.29-alpine

FROM ${NODE_IMAGE} AS source
ENV CI=true
WORKDIR /app
RUN npm install --global pnpm@11.10.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/api-client/package.json packages/api-client/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter "ev360-web..."
COPY packages packages
COPY scripts/release-env.mjs scripts/
COPY apps/web apps/web
RUN pnpm --filter @ev360/shared run build

# A release bundle refuses a demo API on purpose. So the demo has its own, clearly marked build.
FROM source AS demo-build
RUN NODE_ENV=development VITE_API_URL=/api pnpm --filter ev360-web exec vite build --mode development

FROM source AS release-build
ARG VITE_API_URL
ARG VITE_DEPLOY_ENV=production
RUN VITE_API_URL="$VITE_API_URL" VITE_DEPLOY_ENV="$VITE_DEPLOY_ENV" pnpm --filter ev360-web run build

FROM ${NGINX_IMAGE} AS demo
COPY docker/nginx.demo.conf /etc/nginx/conf.d/default.conf
COPY --from=demo-build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080

FROM ${NGINX_IMAGE} AS release
COPY docker/nginx.release.conf /etc/nginx/conf.d/default.conf
COPY --from=release-build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
