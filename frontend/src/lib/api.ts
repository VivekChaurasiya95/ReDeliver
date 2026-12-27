import type {
  BrandItem,
  ChatMessage,
  ConversationDetail,
  MetricsSummary,
  PollerStatus,
  ShipmentItem,
} from "@/types/ops";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const REQUEST_TIMEOUT_MS = 60000;
const SYNC_TIMEOUT_MS = 300000;
const VOICE_TIMEOUT_MS = 60000;

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const SESSION_TOKEN_STORAGE_KEY = "redeliver-ops-token";

function getStoredSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function buildHeaders(opsKey?: string, includeJson = true): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) headers["Content-Type"] = "application/json";
  if (opsKey?.trim()) headers["X-Ops-Key"] = opsKey.trim();
  const sessionToken = getStoredSessionToken();
  if (sessionToken) headers["Authorization"] = `Bearer ${sessionToken}`;
  return headers;
}

function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const payload = body as { detail?: unknown; error?: { message?: unknown } };
    if (typeof payload.error?.message === "string") return payload.error.message;
    if (typeof payload.detail === "string") return payload.detail;
    if (Array.isArray(payload.detail)) {
      const messages = payload.detail
        .map((item) => {
          if (item && typeof item === "object" && "msg" in item) return String(item.msg);
          return null;
        })
        .filter(Boolean);
      if (messages.length) return messages.join(". ");
    }
  }
  if (status === 401) return "Your session or operations key is not authorized.";
  if (status === 403) return "Your operator role does not allow this action.";
  return `Request failed (HTTP ${status}).`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${url}`, {
      ...init,
      credentials: "include",
      signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new ApiError(0, "The server took too long to respond. Check the backend and try again.");
    }
    throw new ApiError(0, "Cannot reach the ReDeliver API. Check that the backend is running and try again.");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, errorMessage(body, response.status));
  }
  return response.json() as Promise<T>;
}

async function requestFormData<T>(url: string, form: FormData, headers: Record<string, string> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${url}`, {
      method: "POST",
      credentials: "include",
      headers,
      body: form,
      signal: AbortSignal.timeout(VOICE_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new ApiError(0, "Voice processing took too long. Please try a shorter message.");
    }
    throw new ApiError(0, "Cannot reach the ReDeliver API. Check that the backend server is running and restarted.");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, errorMessage(body, response.status));
  }
  return response.json() as Promise<T>;
}

export interface OperatorSession {
  email: string;
  name: string;
  role: string;
}

export interface PublicSummary {
  total_shipments: number;
  contacted: number;
  resolved: number;
  rescued: number;
  rescue_rate_pct: number;
  rto_rate_pct?: number;
  median_time_to_resolve_minutes: number | null;
}

export const authApi = {
  me: async (): Promise<OperatorSession | null> => {
    const res = await requestJson<{ authenticated: boolean; operator: OperatorSession | null }>("/api/auth/session", {
      headers: buildHeaders(undefined, false),
    });
    return res.authenticated ? res.operator : null;
  },
  login: async (email: string, password: string, expectedRole?: "ops_lead" | "desk_agent"): Promise<OperatorSession> => {
    const res = await requestJson<OperatorSession & { token?: string }>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, expected_role: expectedRole ?? null }),
    });
    if (res.token) setStoredSessionToken(res.token);
    return res;
  },
  logout: async () => {
    setStoredSessionToken(null);
    return requestJson<{ status: string }>("/api/auth/logout", {
      method: "POST",
      headers: buildHeaders(undefined, false),
    });
  },
};

export const publicApi = {
  summary: () => requestJson<PublicSummary>("/api/public/summary"),
};

export const opsApi = {
  listShipments: (
    filters: { awb?: string; reason_code?: string; language?: string; brand?: string; limit?: number },
    opsKey?: string
  ) => {
    const params = new URLSearchParams();
    if (filters.awb) params.set("awb", filters.awb);
    if (filters.reason_code) params.set("reason_code", filters.reason_code);
    if (filters.language) params.set("language", filters.language);
    if (filters.brand) params.set("brand", filters.brand);
    params.set("limit", String(filters.limit ?? 200));
    return requestJson<{ items: ShipmentItem[]; count: number }>(
      `/api/ops/shipments?${params.toString()}`,
      { headers: buildHeaders(opsKey, false) }
    );
  },

  getMetrics: (
    filters: { brand?: string; from_date?: string; to_date?: string } = {},
    opsKey?: string
  ) => {
    const params = new URLSearchParams();
    if (filters.brand) params.set("brand", filters.brand);
    if (filters.from_date) params.set("from_date", filters.from_date);
    if (filters.to_date) params.set("to_date", filters.to_date);
    const query = params.toString();
    return requestJson<MetricsSummary>(`/api/ops/metrics${query ? `?${query}` : ""}`, {
      headers: buildHeaders(opsKey, false),
    });
  },

  getPollerStatus: (opsKey?: string) =>
    requestJson<PollerStatus>("/api/ops/poller/status", {
      headers: buildHeaders(opsKey, false),
    }),

  listBrands: (opsKey?: string) =>
    requestJson<{ items: BrandItem[] }>("/api/ops/brands", {
      headers: buildHeaders(opsKey, false),
    }),

  upsertBrand: (
    payload: {
      name: string;
      tone_config?: { style?: string; greeting_prefix?: string };
      allowed_languages?: string[];
      policy_config?: { max_reminders?: number; allow_prepaid?: boolean; allowed_actions?: string[] };
      tms_api_key?: string;
      webhook_secret?: string;
    },
    opsKey?: string
  ) =>
    requestJson<BrandItem>("/api/ops/brands", {
      method: "POST",
      headers: buildHeaders(opsKey),
      body: JSON.stringify(payload),
    }),

  getConversation: (conversationId: string, opsKey?: string) =>
    requestJson<ConversationDetail>(`/api/ops/conversations/${conversationId}`, {
      headers: buildHeaders(opsKey, false),
    }),

  takeover: (conversationId: string, opsKey?: string) =>
    requestJson<{ status: string; state: string }>(`/api/ops/conversations/${conversationId}/takeover`, {
      method: "POST",
      headers: buildHeaders(opsKey),
    }),

  release: (conversationId: string, opsKey?: string) =>
    requestJson<{ status: string; state: string }>(`/api/ops/conversations/${conversationId}/release`, {
      method: "POST",
      headers: buildHeaders(opsKey),
    }),

  sendHumanMessage: (conversationId: string, text: string, opsKey?: string) =>
    requestJson<{ status: string; text: string }>(`/api/ops/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: buildHeaders(opsKey),
      body: JSON.stringify({ text }),
    }),

  sendCustomerMessage: (conversationId: string, text: string) =>
    requestJson<{ messages: { text: string }[] }>(`/api/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: buildHeaders(undefined),
      body: JSON.stringify({ text }),
    }),

  getPublicConversation: (conversationId: string) =>
    requestJson<{
      conversation_id: string;
      awb_masked: string;
      state: string;
      language: string;
      outcome: string | null;
      opted_out: boolean;
      messages: ChatMessage[];
    }>(`/api/conversations/${conversationId}`),

  startCustomerChat: (awb: string, tmsApiKey?: string) =>
    requestJson<{ conversation_id: string; messages: { text: string }[] }>("/api/conversations/start", {
      method: "POST",
      headers: buildHeaders(undefined),
      body: JSON.stringify({ awb, tms_api_key: tmsApiKey || null }),
    }),

  retryAction: (actionId: string, opsKey?: string) =>
    requestJson<{ id: string; status: string }>(`/api/ops/actions/${actionId}/retry`, {
      method: "POST",
      headers: buildHeaders(opsKey),
    }),

  triggerPoller: (tmsApiKey?: string, opsKey?: string) =>
    requestJson<{ status: string; ingested_count: number }>("/api/ops/poller/trigger", {
      method: "POST",
      headers: buildHeaders(opsKey),
      body: JSON.stringify({ tms_api_key: tmsApiKey || null }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    }),

  contactShipment: (shipmentId: string, opsKey?: string) =>
    requestJson<{ status: string; conversation_id: string; state: string }>(
      `/api/ops/shipments/${shipmentId}/contact`,
      {
        method: "POST",
        headers: buildHeaders(opsKey),
      }
    ),

  getWhatsAppStatus: (opsKey?: string) =>
    requestJson<{
      configured: boolean;
      access_token_configured?: boolean;
      phone_number_id_configured?: boolean;
      app_secret_configured?: boolean;
      webhook_verify_configured?: boolean;
      api_version: string;
      phone_number_id_masked: string | null;
    }>("/api/ops/channels/whatsapp/status", { headers: buildHeaders(opsKey, false) }),

  listOperators: (opsKey?: string) =>
    requestJson<{
      items: { id: string; email: string; name: string; role: string; is_active: boolean; created_at: string }[];
    }>("/api/ops/operators", { headers: buildHeaders(opsKey, false) }),

  createOperator: (
    payload: { email: string; name: string; role: "desk_agent" | "ops_lead"; password: string },
    opsKey?: string
  ) =>
    requestJson<{ id: string; email: string; name: string; role: string; is_active: boolean; created_at: string }>(
      "/api/ops/operators",
      {
        method: "POST",
        headers: buildHeaders(opsKey),
        body: JSON.stringify(payload),
      }
    ),

  updateOperator: (
    operatorId: string,
    payload: { is_active?: boolean; role?: "desk_agent" | "ops_lead"; password?: string },
    opsKey?: string
  ) =>
    requestJson<{ id: string; email: string; name: string; role: string; is_active: boolean; created_at: string }>(
      `/api/ops/operators/${operatorId}`,
      {
        method: "PATCH",
        headers: buildHeaders(opsKey),
        body: JSON.stringify(payload),
      }
    ),

  testWhatsApp: (toPhone: string, message?: string, opsKey?: string) =>
    requestJson<{ status: string }>("/api/ops/channels/whatsapp/test", {
      method: "POST",
      headers: buildHeaders(opsKey),
      body: JSON.stringify({ to_phone: toPhone, ...(message ? { message } : {}) }),
    }),

  synthesizeVoice: (text: string, language = "en") =>
    requestJson<{ audio_base64: string | null; mime_type: string; language: string; locale: string }>(
      "/api/voice/tts",
      {
        method: "POST",
        headers: buildHeaders(undefined),
        body: JSON.stringify({ text, language }),
      }
    ),

  sendCustomerVoice: async (
    conversationId: string,
    payload: { blob?: Blob | null; transcript?: string; languageHint?: string }
  ) => {
    const form = new FormData();
    if (payload.blob) form.append("file", payload.blob, "voice.webm");
    if (payload.transcript) form.append("transcript", payload.transcript);
    if (payload.languageHint) form.append("language_hint", payload.languageHint);

    return requestFormData<{
      transcript: string;
      language: string;
      language_name: string;
      locale: string;
      replies: { text: string; audio_base64: string | null; mime_type: string }[];
    }>(`/api/conversations/${conversationId}/voice`, form);
  },

  sendOperatorVoice: async (
    conversationId: string,
    payload: { blob?: Blob | null; transcript?: string; languageHint?: string },
    opsKey?: string
  ) => {
    const form = new FormData();
    if (payload.blob) form.append("file", payload.blob, "operator-voice.webm");
    if (payload.transcript) form.append("transcript", payload.transcript);
    if (payload.languageHint) form.append("language_hint", payload.languageHint);

    const headers: Record<string, string> = {};
    if (opsKey?.trim()) headers["X-Ops-Key"] = opsKey.trim();

    return requestFormData<{
      status: string;
      transcript: string;
      language: string;
      whatsapp: string;
    }>(`/api/ops/conversations/${conversationId}/voice`, form, headers);
  },

  triggerOutboundVoiceCall: (conversationId: string, opsKey?: string) =>
    requestJson<{
      status: string;
      provider: string;
      call_sid: string | null;
      language: string;
      locale: string;
      script: string;
      audio_base64: string | null;
      mime_type: string;
    }>(`/api/ops/conversations/${conversationId}/voice-call`, {
      method: "POST",
      headers: buildHeaders(opsKey),
    }),

  checkPincode: (pincode: string, opsKey?: string) =>
    requestJson<{ pincode: string; valid: boolean; serviceable: boolean; city?: string; state?: string }>(
      `/api/ops/pincodes/${encodeURIComponent(pincode)}`,
      { headers: buildHeaders(opsKey, false) }
    ),
};
