/* ============================================================================
   MODESHIFT - typed API client
   Every endpoint in BUILD_CONTRACT (prefix /api). In dev, Vite proxies /api and
   /assets to http://127.0.0.1:8000; in prod the backend serves both.
   Includes an SSE helper that POSTs a JSON body and parses `data:` lines from a
   ReadableStream (chat / townhall / autopilot all stream this way).
   ========================================================================== */
import type {
  AutopilotEvent,
  BootstrapPayload,
  ChatEvent,
  ChatMessage,
  ComfyJob,
  ComfyStatus,
  Mode,
  Policy,
  ResidentDetail,
  SimResult,
  TownHallEvent,
} from './types';

const BASE = '/api';

async function jsonFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`API ${path} failed: ${res.status} ${res.statusText} ${body}`);
  }
  return (await res.json()) as T;
}

/* ---- Plain JSON endpoints ----------------------------------------------- */

export function getBootstrap(signal?: AbortSignal): Promise<BootstrapPayload> {
  return jsonFetch<BootstrapPayload>('/bootstrap', { method: 'GET', signal });
}

export function compilePolicy(text: string, signal?: AbortSignal): Promise<Policy> {
  return jsonFetch<Policy>('/compile_policy', {
    method: 'POST',
    body: JSON.stringify({ text }),
    signal,
  });
}

export interface SimulateResponse {
  result: SimResult;
  modes: Array<{ id: number; mode: Mode }>;
}

export function simulate(policy: Policy, signal?: AbortSignal): Promise<SimulateResponse> {
  return jsonFetch<SimulateResponse>('/simulate', {
    method: 'POST',
    body: JSON.stringify({ policy }),
    signal,
  });
}

export function getResident(id: number, signal?: AbortSignal): Promise<ResidentDetail> {
  return jsonFetch<ResidentDetail>(`/resident/${id}`, { method: 'GET', signal });
}

/* ---- ComfyUI (optional) -------------------------------------------------- */

export function comfyPaint(
  prompt: string,
  kind: string,
  signal?: AbortSignal,
): Promise<ComfyJob> {
  return jsonFetch<ComfyJob>('/comfy/paint', {
    method: 'POST',
    body: JSON.stringify({ prompt, kind }),
    signal,
  });
}

export function comfyStatus(jobId: string, signal?: AbortSignal): Promise<ComfyStatus> {
  return jsonFetch<ComfyStatus>(`/comfy/status/${jobId}`, { method: 'GET', signal });
}

/* ---- SSE core ------------------------------------------------------------ */
/**
 * POST a JSON body and stream Server-Sent-Events, parsing each `data:` line as
 * JSON and invoking `onEvent`. Resolves when the stream closes. Honours an
 * AbortSignal. The backend emits text/event-stream with `data: {...}\n\n`.
 */
export async function sseStream<E>(
  path: string,
  body: unknown,
  onEvent: (event: E) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => '');
    throw new Error(`SSE ${path} failed: ${res.status} ${res.statusText} ${txt}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const flushEvent = (raw: string) => {
    // An SSE event may span multiple `data:` lines; concatenate their payloads.
    const dataLines = raw
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart());
    if (dataLines.length === 0) return;
    const payload = dataLines.join('\n');
    if (payload === '' || payload === '[DONE]') return;
    try {
      onEvent(JSON.parse(payload) as E);
    } catch {
      // Ignore keep-alive / non-JSON comment frames.
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Events are separated by a blank line.
      let sep: number;
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const chunk = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        flushEvent(chunk);
      }
    }
    // Flush any trailing event without a terminating blank line.
    if (buffer.trim()) flushEvent(buffer);
  } finally {
    reader.releaseLock();
  }
}

/* ---- Streaming feature endpoints ---------------------------------------- */

export function streamChat(
  residentId: number,
  messages: ChatMessage[],
  onEvent: (e: ChatEvent) => void,
  opts?: { policy?: Policy; signal?: AbortSignal },
): Promise<void> {
  return sseStream<ChatEvent>(
    `/chat/${residentId}`,
    { policy: opts?.policy, messages },
    onEvent,
    opts?.signal,
  );
}

export function streamTownHall(
  policy: Policy,
  onEvent: (e: TownHallEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  return sseStream<TownHallEvent>('/townhall', { policy }, onEvent, signal);
}

export interface AutopilotRequest {
  goal: string;
  budget_annual: number;
  protect_low_income: boolean;
}

export function streamAutopilot(
  req: AutopilotRequest,
  onEvent: (e: AutopilotEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  return sseStream<AutopilotEvent>('/autopilot', req, onEvent, signal);
}
