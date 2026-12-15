// Mock API for component tests (MSW). Tests add their own handlers with server.use(...).
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

export const handlers = [
  http.post("*/api/auth/refresh/", () => new HttpResponse(null, { status: 204 })),
  http.get("*/api/config/", () => HttpResponse.json({ majors: [{ value: "CSE", label: "CSE" }], ai_enabled: false })),
  http.get("*/api/console/site/", () => HttpResponse.json({})),
  http.post("*/api/monitor/beacon/", () => new HttpResponse(null, { status: 204 })),
];

export const server = setupServer(...handlers);
export { http, HttpResponse };
