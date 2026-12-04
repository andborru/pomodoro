# syntax=docker/dockerfile:1

# Bygger frontend (Vite) og server (tsc), og pakker et lite produksjonsimage
# som serverer ALT fra samme opphav: /api/* fra Fastify, resten er SPA-et.

# ---------- 1) Bygg frontend ----------
FROM node:22-alpine AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts index.html ./
COPY src ./src
COPY shared ./shared
COPY public ./public
# Tom streng = same-origin: klienten kaller /api/... relativt (ikke localhost).
ENV VITE_API_URL=""
RUN npm run build

# ---------- 2) Bygg server ----------
FROM node:22-alpine AS serverbuild
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
# zod må ligge i ROT-node_modules, akkurat som lokalt: server-kilde og shared/
# deler ETT zod-instans. To instanser ødelegger instanceof-sjekken for ZodError.
COPY --from=frontend /app/node_modules/zod /app/node_modules/zod
# Rotens package.json ("type": "module") må ligge OVER shared/ – uten den
# kompilerte NodeNext shared-filene som CommonJS, og ESM-importene krasjer.
COPY package.json /app/package.json
COPY server/tsconfig.json ./
COPY server/src ./src
COPY server/drizzle ./drizzle
COPY shared /app/shared
RUN npm run build

# ---------- 3) Runtime ----------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
# Samme enkelt-instans-krav: kompilert dist/server og dist/shared skal begge
# finne zod i rot-node_modules (server/node_modules har den bevisst ikke).
COPY --from=frontend /app/node_modules/zod /app/node_modules/zod
COPY --from=serverbuild /app/server/dist ./dist
COPY --from=serverbuild /app/server/drizzle ./drizzle
COPY --from=frontend /app/dist /app/frontend-dist
ENV STATIC_DIR=/app/frontend-dist
ENV HOST=0.0.0.0
EXPOSE 4000
# PORT settes av Render (eller 4000 lokalt). Migrasjoner kjører ved oppstart
# (RUN_MIGRATIONS=true som default) – skjemaet opprettes automatisk i Neon.
CMD ["node", "dist/server/src/index.js"]
