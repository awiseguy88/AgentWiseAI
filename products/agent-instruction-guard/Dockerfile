FROM node:24-alpine
WORKDIR /app
COPY . .
EXPOSE 8787
ENTRYPOINT ["node","src/cli.js","serve"]
CMD ["--host","0.0.0.0"]
