FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY server.js ./
COPY public ./public
COPY seed ./seed
ENV DATA_DIR=/data PORT=8080 NODE_ENV=production
VOLUME /data
EXPOSE 8080
CMD ["node", "server.js"]
