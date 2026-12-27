export interface ShipmentItem {
  shipment_id: string;
  awb: string;
  awb_masked: string;
  brand: string | null;
  reason_code: string;
  status: string;
  payment_mode: string;
  cod_inr: number;
  high_value?: boolean;
  sla_age_minutes?: number;
  attempted_at: string | null;
  conversation_id: string | null;
  conversation_state: string;
  language: string;
  outcome: string | null;
  human_takeover: boolean;
  opted_out: boolean;
  reminder_count: number;
}

export interface ChatMessage {
  id: string;
  sender: "customer" | "agent" | "human" | "system" | string;
  text: string;
  language: string | null;
  created_at: string;
}

export interface TMSActionItem {
  id: string;
  action_type: string;
  status: "PROPOSED" | "CONFIRMED" | "PENDING" | "SUCCEEDED" | "FAILED" | "UNKNOWN" | "RECONCILED" | string;
  attempt_count: number;
  last_error_code: string | null;
  updated_at: string;
}

export interface TimelineEventItem {
  id: string;
  event_type: string;
  summary: string;
  actor_type: string;
  created_at: string;
}

export interface ConversationDetail {
  conversation_id: string;
  awb: string;
  awb_masked: string;
  brand: string | null;
  reason_code: string;
  state: string;
  language: string;
  outcome: string | null;
  reminder_count: number;
  human_takeover: boolean;
  opted_out: boolean;
  created_at?: string;
  last_activity_at?: string | null;
  shipment?: {
    status: string;
    payment_mode: string;
    cod_inr: number;
    attempted_at: string | null;
  };
  messages: ChatMessage[];
  actions: TMSActionItem[];
  timeline: TimelineEventItem[];
}

export interface MetricsSummary {
  total_shipments: number;
  contacted: number;
  engaged_count?: number;
  resolved: number;
  rescued: number;
  rescue_rate_pct: number;
  engaged_rescue_rate_pct?: number;
  rto_count: number;
  rto_rate_pct: number;
  opted_out: number;
  human_takeover_count?: number;
  median_time_to_resolve_minutes: number | null;
  estimated_cost_per_rescue_inr: number | null;
  estimated_freight_saved_inr?: number | null;
  outcome_breakdown?: Record<string, number>;
  language_breakdown?: {
    language: string;
    total: number;
    rescued: number;
    rescue_rate_pct: number;
  }[];
  reason_breakdown?: {
    reason_code: string;
    total: number;
    rescued: number;
    rescue_rate_pct: number;
  }[];
  tms_action_health?: {
    total: number;
    succeeded: number;
    reconciled: number;
    pending: number;
    unknown: number;
    failed: number;
  };
  definitions?: {
    rescue_rate?: string;
    rto_rate?: string;
    median_time_to_resolve?: string;
    cost_per_rescue?: string;
  };
}

export interface PollerStatus {
  feed_name: string;
  last_page_or_cursor: string | null;
  last_success_at: string | null;
  environment?: string;
}

export interface BrandItem {
  id: string;
  name: string;
  tone_config?: { style?: string; greeting_prefix?: string };
  allowed_languages?: string[];
  policy_config?: { max_reminders?: number; allow_prepaid?: boolean; allowed_actions?: string[] };
  has_tms_api_key?: boolean;
  has_webhook_secret?: boolean;
}
