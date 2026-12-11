FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM node:20-alpine
WORKDIR /app/backend
ENV NODE_ENV=production STATIC_DIR=/app/public
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY backend/scripts ./scripts
COPY database /app/database
COPY --from=web /web/dist /app/public
USER node
EXPOSE 3001
CMD ["sh", "-c", "node scripts/db-init.js --if-empty && node src/server.js"]
