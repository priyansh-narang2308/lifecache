import Constants from 'expo-constants';

/**
 * Counts every network request LifeCache's own code makes, so the Privacy tab can show
 * what actually left the phone, not just say nothing did. It wraps the three ways
 * JavaScript reaches the network (fetch, XMLHttpRequest, WebSocket) when the app starts.
 *
 * During development the app talks to its development server (code reloads, logs):
 * that traffic is to this computer, not the internet, so it's counted separately.
 */

export type NetworkActivity = {
  /** Requests to anywhere but the development server, since the app started. */
  requests: number;
  /** Bytes those requests sent (bodies we can measure). */
  bytesSent: number;
  /** The last few hosts contacted, newest first. */
  hosts: string[];
  /** Requests to the development server (development builds only). */
  devServer: number;
  since: number;
};

const activity: NetworkActivity = {
  requests: 0,
  bytesSent: 0,
  hosts: [],
  devServer: 0,
  since: Date.now(),
};
const listeners = new Set<() => void>();

/** The development server's host ("192.168.1.5:8081"), when there is one. */
const devHost = __DEV__ ? (Constants.expoConfig?.hostUri ?? '').split('/')[0] : '';

function hostOf(url: string): string {
  return /^[a-z]+:\/\/([^/?#]+)/i.exec(url)?.[1] ?? url;
}

function sizeOf(body: unknown): number {
  if (body == null) return 0;
  if (typeof body === 'string') return new TextEncoder().encode(body).length;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  return 0; // FormData, Blob: counted as a request, size unknown
}

function record(url: string, body?: unknown) {
  const host = hostOf(url);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  if (devHost && (host === devHost || local)) activity.devServer += 1;
  else {
    activity.requests += 1;
    activity.bytesSent += sizeOf(body);
    activity.hosts = [host, ...activity.hosts.filter((h) => h !== host)].slice(0, 5);
  }
  listeners.forEach((l) => l());
}

let installed = false;

/** Start counting. Runs when this file is first imported: the root layout imports it before anything else. */
function watchNetwork() {
  if (installed) return;
  installed = true;

  const fetch0 = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    record(url, init?.body);
    return fetch0(input, init);
  };

  const XHR = globalThis.XMLHttpRequest;
  if (XHR) {
    const open0 = XHR.prototype.open;
    const send0 = XHR.prototype.send;
    const urls = new WeakMap<XMLHttpRequest, string>();
    XHR.prototype.open = function (
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      ...rest: unknown[]
    ) {
      urls.set(this, String(url));
      return (open0 as (...args: unknown[]) => void).call(this, method, url, ...rest);
    };
    XHR.prototype.send = function (
      this: XMLHttpRequest,
      body?: Document | XMLHttpRequestBodyInit | null
    ) {
      record(urls.get(this) ?? '', body);
      return send0.call(this, body);
    };
  }

  const WS = globalThis.WebSocket;
  if (WS) {
    globalThis.WebSocket = new Proxy(WS, {
      construct(target, args: ConstructorParameters<typeof WebSocket>) {
        record(String(args[0]));
        return new target(...args);
      },
    });
  }
}

export function networkActivity(): NetworkActivity {
  return { ...activity, hosts: [...activity.hosts] };
}

/** Called whenever a request is counted; returns a function that stops listening. */
export function onNetworkActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

watchNetwork();
