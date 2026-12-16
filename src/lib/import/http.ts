/** Fetch with retry on 429/5xx, honoring Retry-After. Throws HttpError for other statuses. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

export interface FetchOptions extends RequestInit {
  /** max attempts (default 3) */
  attempts?: number;
  /** base retry delay in ms (default 1500) */
  retryDelayMs?: number;
  /** injectable for tests */
  fetchImpl?: typeof fetch;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchWithRetry(url: string, opts: FetchOptions = {}): Promise<Response> {
  const { attempts = 3, retryDelayMs = 1500, fetchImpl = fetch, ...init } = opts;
  const fetchWithTimeout = async (url: string, o: RequestInit) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try { return await fetchImpl(url, { ...o, signal: o.signal ?? ctrl.signal }); } finally { clearTimeout(timer); }
  };
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchWithTimeout(url, init);
      if (res.status === 429) {
        if (i === attempts - 1) throw new HttpError(429, "Limite de débit atteinte (429), réessayez plus tard");
        const retryAfter = Number(res.headers.get("Retry-After"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : retryDelayMs * (i + 1));
        continue;
      }
      if (res.status >= 500) {
        if (i === attempts - 1) throw new HttpError(res.status, `Erreur serveur (${res.status})`);
        await sleep(retryDelayMs * (i + 1));
        continue;
      }
      if (res.status === 404) throw new HttpError(404, "Utilisateur ou ressource introuvable (404)");
      if (!res.ok) throw new HttpError(res.status, `Erreur HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (e instanceof HttpError && (e.status === 404 || e.status === 429)) throw e;
      lastErr = e;
      if (i === attempts - 1) throw e;
      await sleep(retryDelayMs * (i + 1));
    }
  }
  throw lastErr;
}

export async function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
  const res = await fetchWithRetry(url, {
    ...opts,
    headers: { Accept: "application/json", ...(opts.headers ?? {}) },
  });
  return (await res.json()) as T;
}
