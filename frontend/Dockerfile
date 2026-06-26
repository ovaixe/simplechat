# --- Build stage: compile the React app to static assets ---
FROM node:20-alpine AS build

WORKDIR /app

# Install deps first so they cache across source changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# --- Serve stage: nginx serves the static build and proxies API + WS ---
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
