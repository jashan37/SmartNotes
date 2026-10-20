# syntax=docker/dockerfile:1

# ---- Build: install everything and build the React client ----
FROM node:22-slim AS build
WORKDIR /app

# Copy only the package files first, so `npm ci` is cached until dependencies change.
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

COPY . .
RUN npm run build \
 && npm prune --omit=dev

# ---- Run: just the server, its production dependencies and the built client ----
FROM node:22-slim
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist

# Don't run as root inside the container.
USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/src/server.js"]
