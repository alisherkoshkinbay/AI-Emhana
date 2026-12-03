# ---- stage 1: build the React frontend
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- stage 2: Express API that also serves the built frontend
FROM node:22-alpine
WORKDIR /app/backend
ENV NODE_ENV=production FRONTEND_DIST=../frontend/dist PORT=4000
COPY backend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY backend/ ./
COPY --from=web /web/dist /app/frontend/dist
RUN chown -R node /app
USER node
EXPOSE 4000
HEALTHCHECK CMD wget -qO- http://localhost:4000/api/health || exit 1
CMD ["npx", "tsx", "src/index.ts"]
