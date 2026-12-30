# 1. Stand (Commit und Datum) in die Seite schreiben
FROM node:22-alpine AS build
WORKDIR /src
RUN apk add --no-cache git
COPY . .
RUN v=$(git -c safe.directory=/src log -1 --format='%h vom %cd' --date=format:'%d.%m.%Y %H:%M' 2>/dev/null || echo unbekannt); \
    sed -i "s/__VERSION__/$v/" public/index.html

# 2. Ausliefern
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/public/ /usr/share/nginx/html/
