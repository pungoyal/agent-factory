# Disposable builder environment: one container per task, destroyed after.
# Build on the control-plane box:  docker build -t factory-builder:latest runner/builder
FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends git gh postgresql-client jq ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN corepack enable && npm i -g @anthropic-ai/claude-code tsx \
 && npx -y playwright@latest install --with-deps chromium

RUN useradd -m builder
USER builder
WORKDIR /home/builder

# Install the factory plugin (hooks, builder persona, design reviewer, evidence skill) for every session.
ENV CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1
RUN claude plugin marketplace add pungoyal/agent-factory && claude plugin install factory@agent-factory

ENV PNPM_STORE_DIR=/pnpm-store
COPY --chown=builder entrypoint.sh /usr/local/bin/entrypoint.sh
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
