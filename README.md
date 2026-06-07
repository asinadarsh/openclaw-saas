# OpenClaw SaaS

> A multi-tenant platform that gives every user their **own private, isolated OpenClaw instance** — provisioned on demand as a dedicated Docker container with its own persistent volume and reverse-proxy subdomain.

![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-dockerode-2496ED?logo=docker&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Caddy](https://img.shields.io/badge/Caddy-reverse--proxy-1F88C0?logo=caddy&logoColor=white)
![Tests](https://img.shields.io/badge/tests-Mocha%20%2B%20Sinon%20%2B%20Supertest-success)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## What it does

OpenClaw SaaS turns a single-tenant tool into a hosted product. When a user clicks **“Create My Instance”**, the control-plane API:

1. Creates a **named Docker volume** for that user (persistent workspace).
2. Spins up a **dedicated container** from the `openclaw-saas` image running the OpenClaw gateway.
3. Allocates a **unique host port** and attaches the container to an isolated bridge network.
4. Registers a **Caddy reverse-proxy route** so the instance is reachable at `https://<userId>.localhost`.

Each tenant is fully isolated at the container + volume + network level — the core systems-design challenge this project solves.

---

## Architecture

```mermaid
flowchart LR
    U[User] -->|"Create My Instance"| FE[Next.js Storefront<br/>dashboard]
    FE -->|"POST /instances"| API[Control-Plane API<br/>Express + dockerode]
    API -->|Docker Engine API| DK[(Docker Engine)]
    DK --> C1[Container: user-A<br/>+ volume openclaw-ws-A]
    DK --> C2[Container: user-B<br/>+ volume openclaw-ws-B]
    API -->|Admin API| CADDY[Caddy reverse proxy]
    CADDY -->|"a.localhost"| C1
    CADDY -->|"b.localhost"| C2
```

### Provisioning sequence

```mermaid
sequenceDiagram
    participant FE as Storefront
    participant API as Control-Plane API
    participant Docker as Docker Engine
    participant Caddy as Caddy

    FE->>API: POST /instances { userId }
    API->>Docker: createVolume(openclaw-ws-<id>)
    API->>Docker: createContainer(openclaw-saas:latest)
    API->>Docker: container.start()
    API->>Caddy: add reverse-proxy route <id>.localhost
    API-->>FE: 201 { containerId, url, status: running }
```

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Control-plane API | Node.js 22, **Express 5**, **dockerode** (Docker Engine API client) |
| Frontend | **Next.js 14** (App Router), React 18, **TypeScript**, Tailwind CSS |
| Reverse proxy | **Caddy** (Admin API for dynamic routing) |
| Runtime image | Debian (bookworm) + globally installed `openclaw` CLI |
| Testing | **Mocha**, **Chai**, **Sinon** (mocks), **Supertest** (HTTP) |
| Deployment | **Azure** — Azure Container Registry + App Service |

---

## Repository structure

```
openclaw-saas/
├── openclaw-saas-api/          # Control-plane: provisions & tracks instances
│   ├── src/server.js           #   Express app (dependency-injected for testability)
│   ├── start.js                #   Entry point
│   └── test/                   #   Unit (mocked Docker) + integration (real Docker)
├── openclaw-saas-storefront/   # Next.js + TypeScript + Tailwind UI
│   └── src/app/                #   Landing page + provisioning dashboard
├── docker/Dockerfile           # The per-tenant OpenClaw runtime image
├── caddy/                      # Caddy Admin API config for dynamic routing
└── docs/TESTING_PLAN_PHASE2.md # Test strategy
```

---

## Running locally

**Prerequisites:** Node.js 18+, Docker Engine running, (optional) Caddy.

```bash
# 1. Build the per-tenant runtime image (tag must match the API)
docker build -t openclaw-saas:latest ./docker

# 2. Create the isolated network the API attaches containers to
docker network create openclaw-saas-net

# 3. Start the control-plane API
cd openclaw-saas-api
npm install
cp .env.example .env
npm start                 # → http://localhost:3000

# 4. In a second terminal, start the storefront
cd openclaw-saas-storefront
npm install
cp .env.example .env.local
npm run dev               # → http://localhost:3001 (or next free port)
```

Open the dashboard and click **Create My Instance** to provision a container.

---

## API reference

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `POST` | `/instances` | `{ "userId": "string" }` | Provisions a container + volume for the user. Returns `201` with instance details, `409` if one already exists. |
| `GET`  | `/instances` | — | Lists all active instances. |

Example:

```bash
curl -X POST http://localhost:3000/instances \
  -H "Content-Type: application/json" \
  -d '{"userId": "demo-user"}'
```

---

## Testing

The API is written with **dependency injection** — `createServer(dockerInstance, fetchInstance)` accepts the Docker client and `fetch` as arguments — which makes it fully unit-testable without touching a real Docker daemon.

```bash
cd openclaw-saas-api

npm test                  # Unit + error-path tests (Docker fully mocked with Sinon)
npm run test:integration  # Integration tests (requires a running Docker daemon)
```

- **Unit tests** stub `dockerode` and `fetch`, asserting the API calls the right Docker operations and returns the correct status codes.
- **Integration tests** create a *real* container + volume, verify they’re running via `docker inspect`, then clean up after themselves.

---

## Deployment (Azure)

The runtime image is built in **Azure Container Registry** and the control plane runs on **Azure App Service** (Central India region).

```bash
# Build & push the image to ACR
az acr build --registry <your-registry> --image openclaw-saas:latest ./docker

# Deploy the control-plane API to App Service
az webapp up --name <app-name> --resource-group <rg> --runtime "NODE:22-lts" --location centralindia
```

> The App Service is given a **managed identity** with pull access to the registry, and `SCM_DO_BUILD_DURING_DEPLOYMENT=true` so dependencies are installed on deploy.

---

## Design notes & roadmap

This is a **working proof-of-concept** with deliberate, documented simplifications:

- **Instance registry is in-memory** (`instances` map) — production would back this with a database.
- **Caddy routing is mocked in the dev branch** to bypass host restrictions; the full Admin-API integration is preserved in the code (commented) and config lives in `caddy/`.
- **Authentication is stubbed** — the dashboard sends a fixed `userId`; the next step is wiring real sessions so `userId` comes from the authenticated user.

**Next steps:** persistent instance store · per-user auth · instance teardown endpoint (`DELETE /instances/:id`) · health checks · usage metering.

---

## License

MIT © Adarsh Kumar Singh
