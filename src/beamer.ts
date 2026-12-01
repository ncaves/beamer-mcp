/**
 * Minimal HTTP client for the Beamer REST API (https://api.getbeamer.com/v0).
 * Docs: https://getbeamer-api.pages.dev/
 */

export const DEFAULT_BASE_URL = "https://api.getbeamer.com/v0";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface BeamerRequest {
  method: HttpMethod;
  path: string;
  query?: Record<string, unknown>;
  body?: unknown;
}

export interface BeamerResponse {
  status: number;
  data: unknown;
}

export class BeamerError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    message: string,
  ) {
    super(message);
    this.name = "BeamerError";
  }
}

const STATUS_HINTS: Record<number, string> = {
  400: "A parameter is missing or does not follow the spec.",
  401: "The Beamer API key is missing or invalid.",
  403: "This API key is not allowed to access this resource (check the key's permissions or your Beamer plan).",
  404: "Resource not found.",
  405: "Method not allowed on this resource.",
  429: "Beamer API request limit reached (monthly quota or 30 req/s).",
  500: "Beamer returned a server-side error.",
};

export interface BeamerClientOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  userAgent?: string;
}

export class BeamerClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(opts: BeamerClientOptions) {
    if (!opts.apiKey) throw new Error("A Beamer API key is required");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.userAgent = opts.userAgent ?? "beamer-mcp (+https://github.com/ncaves/beamer-mcp)";
  }

  async request(req: BeamerRequest): Promise<BeamerResponse> {
    const url = new URL(this.baseUrl + req.path);
    for (const [key, value] of Object.entries(req.query ?? {})) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }

    const headers: Record<string, string> = {
      "Beamer-Api-Key": this.apiKey,
      Accept: "application/json",
      "User-Agent": this.userAgent,
    };
    let body: string | undefined;
    if (req.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(req.body);
    }

    let res: Response;
    try {
      res = await fetch(url, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new BeamerError(0, null, `Could not reach the Beamer API: ${reason}`);
    }

    const text = await res.text();
    let data: unknown = text;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        /* keep raw text */
      }
    } else {
      data = null;
    }

    if (!res.ok) {
      const hint = STATUS_HINTS[res.status] ?? "Unexpected error.";
      const detail = typeof data === "string" ? data : data ? JSON.stringify(data) : "";
      throw new BeamerError(
        res.status,
        data,
        `Beamer API ${req.method} ${req.path} failed with HTTP ${res.status}. ${hint}${detail ? ` Response: ${detail.slice(0, 1000)}` : ""}`,
      );
    }

    return { status: res.status, data };
  }
}
