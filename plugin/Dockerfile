# Plugin-Ausgabe für StageCraft. Bauen aus dem Repo-Ordner: docker build -f plugin/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY plugin/package.json plugin/server.mjs ./plugin/
COPY plugin/ui ./plugin/ui
COPY src/style.css ./src/
COPY public/assets/fonts ./public/assets/fonts
COPY --from=build /src/dist ./dist
RUN mkdir /daten && chown node:node /daten
ENV PORT=8761 DATEN_DIR=/daten
USER node
EXPOSE 8761
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:8761/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "plugin/server.mjs"]
