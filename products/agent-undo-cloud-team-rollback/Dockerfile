FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY src ./src
COPY config ./config
ENV PORT=4173
ENV DB_PATH=/data/app.db
VOLUME /data
EXPOSE 4173
CMD ["node", "src/server.js"]