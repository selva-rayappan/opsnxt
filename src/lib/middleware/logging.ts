import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

type RouteHandler = (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<NextResponse>;

interface LogEntry {
  requestId: string;
  userId: string | null;
  orgId: string | null;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
}

export function withLogging(handler: RouteHandler): RouteHandler {
  return async (req, context) => {
    const requestId = crypto.randomUUID();
    const start = Date.now();

    let response: NextResponse;
    try {
      response = await handler(req, context);
    } catch (err) {
      const entry: LogEntry = {
        requestId,
        userId: null,
        orgId: null,
        method: req.method,
        path: req.nextUrl.pathname,
        statusCode: 500,
        durationMs: Date.now() - start,
      };
      console.log(JSON.stringify(entry));
      throw err;
    }

    const entry: LogEntry = {
      requestId,
      userId: response.headers.get("x-user-id"),
      orgId: response.headers.get("x-org-id"),
      method: req.method,
      path: req.nextUrl.pathname,
      statusCode: response.status,
      durationMs: Date.now() - start,
    };
    console.log(JSON.stringify(entry));

    return response;
  };
}
