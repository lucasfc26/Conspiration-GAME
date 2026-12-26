# Um arquivo, três alvos: migrate (aplica o esquema), server (NestJS) e web (Nginx com o cliente pronto).
FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/game-engine/package.json packages/game-engine/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY prisma prisma
RUN npm run db:generate
COPY packages packages
COPY apps apps
ARG VITE_BASE=/
ENV VITE_BASE=$VITE_BASE
RUN npm run build

FROM build AS migrate
CMD ["npm", "run", "db:migrate"]

FROM build AS pruned
# O cliente Prisma gerado mora em node_modules/.prisma e sobrevive à poda.
# Depois saem as bibliotecas do cliente web e as ferramentas do Prisma, que o servidor não carrega.
RUN npm prune --omit=dev --no-audit --no-fund \
 && cd node_modules && rm -rf phaser react react-dom @fontsource prisma effect fast-check typescript @types @prisma/engines @prisma/engines-version @prisma/fetch-engine @prisma/config

FROM node:24-bookworm-slim AS server
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=pruned /app/node_modules node_modules
COPY --from=pruned /app/package.json ./
COPY --from=pruned /app/packages packages
COPY --from=pruned /app/apps/server/package.json apps/server/
COPY --from=pruned /app/apps/server/dist apps/server/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--enable-source-maps", "apps/server/dist/main.js"]

FROM nginx:1.29-alpine AS web
COPY deploy/nginx/common.conf /etc/nginx/snippets/conspiracao.conf
COPY deploy/nginx/http.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
