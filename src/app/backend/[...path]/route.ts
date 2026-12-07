import { handlerFor } from "@backend/http/nextHandler";

// The Node.js API (backend-node/), at the address the browser has always used. BACKEND_MODE=spring in next.config.ts
// routes /backend/* back to the Spring Boot API instead (rollback switch).
export const runtime = "nodejs";
export const maxDuration = 120;

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = handlerFor("/backend");
