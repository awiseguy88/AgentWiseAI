FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev || npm install
COPY . .
ENV PORT=3000
ENV NODE_ENV=production
ENV BUNDLE_DIR=/app/data/bundles
EXPOSE 3000
CMD ["node", "src/server.js"]
