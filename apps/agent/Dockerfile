FROM node:24-bookworm-slim
WORKDIR /app
# Railway passes its predefined vars as build args only when declared;
# without this the tracker Agent version line showed commit unset.
ARG RAILWAY_GIT_COMMIT_SHA=""
ENV RAILWAY_GIT_COMMIT_SHA=$RAILWAY_GIT_COMMIT_SHA
COPY package.json package-lock.json ./
COPY apps/agent/package.json apps/agent/
COPY packages/core/package.json packages/core/
COPY packages/answers/package.json packages/answers/
COPY packages/resume/package.json packages/resume/
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm ci --workspace @jobsmith/agent --omit=dev && \
    node node_modules/playwright/cli.js install --with-deps --only-shell chromium
COPY apps/agent/src apps/agent/src
COPY packages/core/src packages/core/src
COPY packages/answers/src packages/answers/src
COPY packages/resume/src packages/resume/src
COPY AGENTS.md ./
COPY apps/agent/RULES*.md apps/agent/
COPY docs/tailored-resume-rules.md docs/
USER node
CMD ["node", "apps/agent/src/queue-worker.ts", "--loop", "--container"]
