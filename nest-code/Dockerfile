# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

RUN npm install -g pnpm@9

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile --ignore-scripts || pnpm install --no-frozen-lockfile

COPY tsconfig.json nest-cli.json ./
COPY src ./src
RUN pnpm run build

# Stage 2: Runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN npm install -g pnpm@9

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts || pnpm install --prod --no-frozen-lockfile

COPY --from=builder /app/dist ./dist

EXPOSE 3000
CMD ["sh", "-c", "pnpm exec typeorm migration:run -d dist/src/database/data-source.js && exec node dist/src/main.js"]