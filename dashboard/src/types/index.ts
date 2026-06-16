export interface Agent {
  id: string;
  agent_key: string;
  name: string;
  role: string;
  model_primary: string;
  created_at: string;
}

export interface Server {
  id: string;
  name: string;
  url: string;
  trust_level: 'trusted' | 'limited' | 'untrusted';
  trust_card: TrustCard;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
}

export interface TrustCard {
  filesystem?: { enabled: boolean; allowlist: string[] };
  network?: { enabled: boolean; allowlist: string[] };
  shell?: { enabled: boolean; allowlist: string[] };
  dangerous_ops?: { enabled: boolean; allowlist: string[] };
  persistence?: { enabled: boolean; allowlist: string[] };
  mcp_trust?: { enabled: boolean; allowlist: string[] };
}

export interface Policy {
  id: string;
  name: string;
  preset: 'strict' | 'balanced' | 'yolo';
  scopes: PolicyScopes;
  verbosity_mode: 'minimal' | 'standard' | 'detailed';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PolicyScopes {
  filesystem: ScopeConfig;
  network: ScopeConfig;
  shell: ScopeConfig;
  dangerous_ops: ScopeConfig;
  persistence: ScopeConfig;
  mcp_trust: ScopeConfig;
}

export interface ScopeConfig {
  enabled: boolean;
  allowlist: string[];
}

export interface Session {
  id: string;
  agent_id: string;
  trigger_source: 'manual' | 'scheduled' | 'auto';
  started_at: string;
  ended_at: string | null;
  status: 'active' | 'completed' | 'errored';
  agent?: Agent;
  events?: Event[];
}

export interface Event {
  id: string;
  session_id: string;
  agent_id: string;
  agent_name: string;
  server_id: string | null;
  server_name?: string | null;
  tool_name: string;
  trigger_source: 'manual' | 'scheduled' | 'auto';
  extracted_target: string;
  policy_rule_triggered: string;
  risk_category: string;
  risk_level: 'low' | 'medium' | 'high';
  tool_domain?: string | null;
  operation_type?: string | null;
  target_type?: string | null;
  target_scope?: string | null;
  classification_confidence?: string | null;
  risk_subtype?: string | null;
  subtype_confidence?: string | null;
  verbosity_mode: 'minimal' | 'standard' | 'detailed';
  consent_id: string | null;
  resolution: 'allow_once' | 'allow_session' | 'deny' | 'pending' | null;
  timestamp: string;
  consent_request?: ConsentRequest;
  policy_decision_details?: PolicyDecisionDetails | null;
}

export interface PolicyDecisionDetails {
  control:
    | "file_access"
    | "network_access"
    | "shell_access"
    | "scheduled_tasks"
    | "unclassified_actions"
    | "policy";
  reasonCode: string;
  reasonText: string;
}

export interface ConsentRequest {
  id: string;
  event_id: string;
  status: 'pending' | 'allow_once' | 'allow_session' | 'denied';
  code: number;
  type: string;
  reason: string;
  details: Record<string, unknown>;
  resolution_options: string[];
  resolved_at: string | null;
  expires_at?: string | null;
  created_at: string;
  policy_decision_details?: PolicyDecisionDetails | null;
}

export interface OnboardingConfig {
  completed: boolean;
  completedAt?: string;
}

export interface AppConfig {
  onboarding?: OnboardingConfig;
}

export type VerbosityMode = 'minimal' | 'standard' | 'detailed';
export type PolicyPreset = 'strict' | 'balanced' | 'yolo';
export type TriggerSource = 'manual' | 'scheduled' | 'auto';
export type RiskLevel = 'low' | 'medium' | 'high';
export type RiskCategory = 'filesystem' | 'network' | 'shell' | 'dangerous_ops' | 'persistence' | 'mcp_trust';
