import { handlerFor } from "@backend/http/nextHandler";

// The Node.js API (backend-node/), at the address the browser has always used.
export const runtime = "nodejs";
export const maxDuration = 120;

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = handlerFor("/backend");
