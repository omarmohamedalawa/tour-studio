FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY gateway.mjs storage.mjs keys.mjs ./
EXPOSE 8080
CMD ["node", "gateway.mjs"]
