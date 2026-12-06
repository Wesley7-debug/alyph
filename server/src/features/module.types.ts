import type { Router } from "express";

/**
 * Every Alyph product area is a self-contained module with its own folder and
 * router. Most modules also have controller, validation, serialization, and
 * service files. Routes are mounted under `/api`.
 */
export interface AlyphModule {
  key: string;
  name: string;
  description: string;
  /** Path relative to `/api`, always starting with a slash. */
  route: string;
  router: Router;
}
