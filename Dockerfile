# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
ARG VITE_BASE_PATH=/
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
RUN npm run build

# Production stage — zero app node_modules (server is bundled into dist/index.cjs)
FROM node:20-alpine AS production

WORKDIR /app

# openssl for local LAN HTTPS certs + fontconfig/ttf-dejavu for sharp SVG text + @elevenlabs/cli for browser OAuth login + sharp for image post-processing
COPY --from=builder /app/package.json ./package.json
RUN apk add --no-cache openssl fontconfig ttf-dejavu && \
    npm install -g @elevenlabs/cli --omit=dev --no-audit --no-fund && \
    SHARP_VER=$(node -p "require('./package.json').dependencies.sharp") && \
    npm install --omit=dev --no-save --no-audit --no-fund "sharp@${SHARP_VER}" && \
    rm -f ./package.json && \
    npm cache clean --force && \
    rm -rf /root/.npm /tmp/*

COPY --from=builder /app/dist ./dist

ENV NODE_ENV=production
ENV PORT=5000
ENV HTTPS_ENABLED=true
ENV HTTPS_PORT=5443
ENV ELEVENLABS_CLI_CONFIG_DIR=/app/data/elevenlabs-cli

EXPOSE 5000 5443 8484

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/network/info').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.cjs"]
