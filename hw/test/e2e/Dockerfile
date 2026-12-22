# Playwright E2E runner (ใช้ใน docker เท่านั้น) · docker build -t voc40b-e2e hw/test/e2e
FROM mcr.microsoft.com/playwright:v1.49.1-jammy
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /e2e
COPY package.json ./
RUN npm install --no-audit --no-fund
ENV NODE_PATH=/e2e/node_modules
