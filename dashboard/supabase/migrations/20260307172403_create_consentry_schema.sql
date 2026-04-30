/*
  # Consentry Database Schema

  1. New Tables
    - `agents` - Agent identities sourced from OpenClaw config
      - `id` (uuid, primary key)
      - `agent_key` (text, unique) - the key from openclaw.json agents section
      - `name` (text) - display name
      - `role` (text) - agent role description
      - `model_primary` (text) - primary model assignment
      - `created_at` (timestamptz)

    - `servers` - MCP server registrations with trust metadata
      - `id` (uuid, primary key)
      - `name` (text) - server display name
      - `url` (text) - server endpoint
      - `trust_level` (text) - trusted/limited/untrusted
      - `trust_card` (jsonb) - scope permissions and metadata
      - `last_seen_at` (timestamptz)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `policies` - Policy configurations with presets and scope toggles
      - `id` (uuid, primary key)
      - `name` (text) - policy name
      - `preset` (text) - strict/balanced/yolo
      - `scopes` (jsonb) - scope toggles and allowlists
      - `verbosity_mode` (text) - minimal/standard/detailed
      - `is_active` (boolean)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `sessions` - Logical task runs
      - `id` (uuid, primary key)
      - `agent_id` (uuid, FK to agents)
      - `trigger_source` (text) - manual/scheduled/auto
      - `started_at` (timestamptz)
      - `ended_at` (timestamptz, nullable)
      - `status` (text) - active/completed/errored

    - `events` - Core event log for policy enforcement actions
      - `id` (uuid, primary key)
      - `session_id` (uuid, FK to sessions)
      - `agent_id` (uuid, FK to agents)
      - `agent_name` (text)
      - `server_id` (uuid, FK to servers, nullable)
      - `tool_name` (text)
      - `trigger_source` (text)
      - `extracted_target` (text)
      - `policy_rule_triggered` (text)
      - `risk_category` (text)
      - `risk_level` (text)
      - `verbosity_mode` (text)
      - `consent_id` (uuid, nullable)
      - `resolution` (text, nullable)
      - `timestamp` (timestamptz)

    - `consent_requests` - Blocked actions awaiting user resolution
      - `id` (uuid, primary key)
      - `event_id` (uuid, FK to events)
      - `status` (text)
      - `code` (integer)
      - `type` (text)
      - `reason` (text)
      - `details` (jsonb)
      - `risk_context` (jsonb)
      - `resolution_options` (jsonb)
      - `resolved_at` (timestamptz, nullable)
      - `created_at` (timestamptz)

    - `settings` - Application-level settings (onboarding state, preferences)
      - `id` (uuid, primary key)
      - `key` (text, unique)
      - `value` (jsonb)
      - `updated_at` (timestamptz)

  2. Security
    - RLS enabled on all tables
    - Anon key gets read-only SELECT access (local dashboard is read-only)
    - Service role retains full access for seeding/writes

  3. Indexes
    - events: timestamp, agent_id, risk_category, session_id
    - consent_requests: status, created_at
    - sessions: agent_id, status

  4. Notes
    - No payload storage per spec
    - Dashboard is read-only; consent resolution happens via conversational interfaces
    - Settings table stores onboarding completion and user preferences
*/

-- Agents table
CREATE TABLE IF NOT EXISTS agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT '',
  model_primary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to agents"
  ON agents FOR SELECT
  TO anon
  USING (agent_key IS NOT NULL);

-- Servers table
CREATE TABLE IF NOT EXISTS servers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  url text NOT NULL DEFAULT '',
  trust_level text NOT NULL DEFAULT 'limited',
  trust_card jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_seen_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE servers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to servers"
  ON servers FOR SELECT
  TO anon
  USING (id IS NOT NULL);

-- Policies table
CREATE TABLE IF NOT EXISTS policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  preset text NOT NULL DEFAULT 'balanced',
  scopes jsonb NOT NULL DEFAULT '{}'::jsonb,
  verbosity_mode text NOT NULL DEFAULT 'standard',
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to policies"
  ON policies FOR SELECT
  TO anon
  USING (id IS NOT NULL);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id),
  trigger_source text NOT NULL DEFAULT 'manual',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  status text NOT NULL DEFAULT 'active'
);

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to sessions"
  ON sessions FOR SELECT
  TO anon
  USING (id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_sessions_agent_id ON sessions(agent_id);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);

-- Events table
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id),
  agent_id uuid NOT NULL REFERENCES agents(id),
  agent_name text NOT NULL DEFAULT '',
  server_id uuid REFERENCES servers(id),
  tool_name text NOT NULL DEFAULT '',
  trigger_source text NOT NULL DEFAULT 'manual',
  extracted_target text NOT NULL DEFAULT '',
  policy_rule_triggered text NOT NULL DEFAULT '',
  risk_category text NOT NULL DEFAULT '',
  risk_level text NOT NULL DEFAULT 'low',
  verbosity_mode text NOT NULL DEFAULT 'standard',
  consent_id uuid,
  resolution text,
  timestamp timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to events"
  ON events FOR SELECT
  TO anon
  USING (id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_agent_id ON events(agent_id);
CREATE INDEX IF NOT EXISTS idx_events_risk_category ON events(risk_category);
CREATE INDEX IF NOT EXISTS idx_events_session_id ON events(session_id);

-- Consent requests table
CREATE TABLE IF NOT EXISTS consent_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id),
  status text NOT NULL DEFAULT 'pending',
  code integer NOT NULL DEFAULT 0,
  type text NOT NULL DEFAULT 'policy_block',
  reason text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  risk_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolution_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE consent_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to consent_requests"
  ON consent_requests FOR SELECT
  TO anon
  USING (id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_consent_requests_status ON consent_requests(status);
CREATE INDEX IF NOT EXISTS idx_consent_requests_created_at ON consent_requests(created_at);

-- Settings table
CREATE TABLE IF NOT EXISTS settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon read access to settings"
  ON settings FOR SELECT
  TO anon
  USING (key IS NOT NULL);
