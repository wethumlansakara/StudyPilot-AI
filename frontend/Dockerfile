FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Nginx passes /api on to the backend, so the site works on any host name
ARG VITE_MAX_UPLOAD_MB=20
RUN VITE_API_URL=/api VITE_MAX_UPLOAD_MB=$VITE_MAX_UPLOAD_MB npm run build


FROM nginx:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
