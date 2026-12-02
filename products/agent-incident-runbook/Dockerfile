FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev || npm install
COPY . .
ENV PORT=3000
ENV NODE_ENV=production
ENV DB_PATH=/data/app.db
EXPOSE 3000
CMD ["node", "src/server.js"]
