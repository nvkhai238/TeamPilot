FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

COPY --from=build /app/package.json /app/server.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/server/geminiService.ts ./src/server/
COPY --from=build /app/src/types/teampilot.ts ./src/types/
COPY --from=build /app/src/utils/briefUpload.ts ./src/utils/
COPY --from=build /app/src/utils/teampilotLogic.ts ./src/utils/
COPY --from=build /app/src/utils/teampilotValidation.ts ./src/utils/

USER node
CMD ["node", "--experimental-strip-types", "server.ts"]
