# Stage 1: Build NestJS API
FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl

COPY backend/package*.json ./
RUN npm install --no-audit --no-fund

COPY backend/prisma ./prisma
RUN npx prisma generate

COPY backend/tsconfig*.json backend/nest-cli.json ./
COPY backend/src ./src
RUN npm run build

# Stage 2: Production runtime (API + Game HTML + Admin Panel)
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
RUN apk add --no-cache openssl && addgroup -S appgroup && adduser -S appuser -G appgroup

COPY backend/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm install --no-save prisma@6.19.3 --no-audit --no-fund

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist

# Static frontend & admin dashboard served by Fastify in backend/src/main.ts
COPY dengue_zap_aedes_defense_v2.html ./public/dengue_zap_aedes_defense_v2.html
COPY login ./public/login

USER appuser
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-3000}/api/health || exit 1

CMD ["sh", "-c", "./node_modules/.bin/prisma db push --skip-generate && node dist/main"]
