# ---- Build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN node ace build

# ---- Production ----
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/build ./
RUN npm ci --omit=dev
EXPOSE 3333
# Migrations au démarrage puis lancement du serveur
CMD ["sh", "-c", "node ace migration:run --force && node bin/server.js"]
