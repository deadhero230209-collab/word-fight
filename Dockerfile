FROM node:22-slim

WORKDIR /app

# Copy workspace manifests and install Linux-native dependencies cleanly
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/

RUN npm install --no-audit --no-fund

# Copy source code, prebuilt dictionaries (common.txt + all_include.txt), and gateway
COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts

# Build Next.js production app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

ENV NODE_ENV=production
ENV API_PORT=4000
ENV API_HOST=127.0.0.1
ENV WEB_PORT=3001
ENV GATEWAY_HOST=0.0.0.0

EXPOSE 3000

CMD ["npm", "start"]
