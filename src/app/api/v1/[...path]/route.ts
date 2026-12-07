import { handlerFor } from "@backend/http/nextHandler";

// The same Node.js API at its versioned public address (https://theprojectsolution.in/api/v1/...).
export const runtime = "nodejs";
export const maxDuration = 120;

export const { GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS } = handlerFor("/api/v1");
