import type { Meta, StoryObj } from "@storybook/react";
import { Typography } from "./Typography";

const meta: Meta<typeof Typography> = {
  title: "UI/Typography",
  component: Typography,
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "A single Typography component that covers every text style in the app. " +
          "Use the `variant` prop to pick a preset, then customize with `weight`, " +
          "`color` (via className), `size`, `uppercase`, or `state`. The `as` prop " +
          "overrides the rendered HTML element without changing the visual style.",
      },
    },
  },
  argTypes: {
    variant: {
      control: "select",
      options: [
        "hero",
        "h1",
        "h2",
        "h3",
        "lead",
        "body",
        "muted",
        "small",
        "code",
        "state",
        "stat",
      ],
    },
    weight: {
      control: "select",
      options: [undefined, "light", "normal", "medium", "semibold"],
    },
    as: {
      control: "select",
      options: ["h1", "h2", "h3", "h4", "p", "span", "small", "code", "div"],
    },
    uppercase: { control: "boolean" },
    size: {
      control: "select",
      options: ["default", "sm"],
    },
    state: {
      control: "select",
      options: [undefined, "active", "inactive"],
    },
    children: { control: "text" },
  },
  args: {
    children: "The quick brown fox jumps over the lazy dog.",
    variant: "body",
  },
};

export default meta;
type Story = StoryObj<typeof Typography>;

// ----------------------------------------------------------------------------
// Variant Catalog
// ----------------------------------------------------------------------------
export const Catalog: Story = {
  name: "All Variants",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="space-y-8">
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          hero
        </code>
        <Typography variant="hero">Welcome to Consentry</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h1
        </code>
        <Typography variant="h1">Onboarding</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h2
        </code>
        <Typography variant="h2">Connect Your AI Client</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          h3
        </code>
        <Typography variant="h3">Policy Enforcement</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          lead
        </code>
        <Typography variant="lead">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          body
        </code>
        <Typography variant="body">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          muted
        </code>
        <Typography variant="muted">
          Select the clients you use. You can connect both.
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          small
        </code>
        <Typography variant="small">Email address</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          small + uppercase
        </code>
        <Typography variant="small" uppercase>
          Detected Servers
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          code
        </code>
        <Typography variant="body">
          Wrap your config with{" "}
          <Typography variant="code">consentry hook</Typography>
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          state (inactive)
        </code>
        <Typography variant="state" state="inactive">
          Welcome &rarr; Connect &rarr; Preset &rarr; Ready
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          state (active)
        </code>
        <Typography variant="state" state="active">
          Completed: Connect Step
        </Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          stat
        </code>
        <Typography variant="stat">42</Typography>
      </div>
      <div className="space-y-1">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          stat + className (amber)
        </code>
        <Typography variant="stat" className="text-amber-500">2</Typography>
      </div>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Interactive Playground
// ----------------------------------------------------------------------------
export const Playground: Story = {
  name: "Playground",
  args: {
    variant: "body",
    children:
      "The quick brown fox jumps over the lazy dog. This text demonstrates the selected variant and any overrides applied via props.",
  },
};

// ----------------------------------------------------------------------------
// Weight Override
// ----------------------------------------------------------------------------
export const WeightOverride: Story = {
  name: "Font Weight Override",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="normal" (default)
        </code>
        <Typography variant="body" weight="normal">
          This is normal weight body text.
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="medium"
        </code>
        <Typography variant="body" weight="medium">
          This is medium weight body text.
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="body" weight="semibold"
        </code>
        <Typography variant="body" weight="semibold">
          This is semibold body text.
        </Typography>
      </div>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Semantic Element Override
// ----------------------------------------------------------------------------
export const SemanticOverride: Story = {
  name: "Semantic Element Override",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="h2" as="h3" (visually h2, semantically h3)
        </code>
        <Typography variant="h2" as="h3">
          Connect Your AI Client
        </Typography>
      </div>
      <div className="space-y-2">
        <code className="text-xs text-neutral-400 uppercase tracking-wider">
          variant="muted" as="span" (inline instead of block)
        </code>
        <Typography variant="body">
          This sentence has a{" "}
          <Typography variant="muted" as="span">
            muted inline span
          </Typography>{" "}
          in the middle.
        </Typography>
      </div>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Active / Inactive State
// ----------------------------------------------------------------------------
export const StateVariants: Story = {
  name: "Tab State Labels",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="flex items-center gap-8 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-lg">
      <Typography variant="state" state="active">
        Completed
      </Typography>
      <Typography variant="state" state="inactive">
        Current
      </Typography>
      <Typography variant="state" state="inactive">
        Future
      </Typography>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Customization via className
// ----------------------------------------------------------------------------
export const CustomColor: Story = {
  name: "Custom Color via className",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="space-y-4">
      <Typography variant="h2" className="text-status-blue">
        Blue Section Header
      </Typography>
      <Typography variant="body" className="text-status-green">
        Green body text using a status color.
      </Typography>
      <Typography variant="small" className="text-status-amber">
        Amber small label.
      </Typography>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Onboarding Composition
// ----------------------------------------------------------------------------
export const OnboardingComposition: Story = {
  name: "Onboarding Wizard Layout",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="max-w-[624px] space-y-8">
      {/* Page header */}
      <div>
        <Typography variant="h1">Onboarding</Typography>
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-4" />
      </div>

      {/* Step tabs */}
      <div className="flex items-center gap-6 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <Typography variant="state" state="active">
          Welcome
        </Typography>
        <Typography variant="state" state="active">
          Connect
        </Typography>
        <Typography variant="state" state="inactive">
          Preset
        </Typography>
        <Typography variant="state" state="inactive">
          Ready
        </Typography>
      </div>

      {/* Welcome section */}
      <div className="space-y-4">
        <Typography variant="hero">Welcome to Consentry</Typography>
        <Typography variant="lead">
          A local MCP policy enforcement layer that prevents out-of-scope
          actions and surfaces structured consent with rich context.
        </Typography>
      </div>

      {/* Feature columns */}
      <div className="grid grid-cols-3 gap-6">
        <div className="space-y-2">
          <Typography variant="h3">Policy Enforcement</Typography>
          <Typography variant="body" size="sm">
            Structured policies with toggles, allowlists across filesystem, and
            more.
          </Typography>
        </div>
        <div className="space-y-2">
          <Typography variant="h3">Conversational Consent</Typography>
          <Typography variant="body" size="sm">
            Rich blocking and consent flows via Telegram, Slack, CLI, or any
            messaging interface.
          </Typography>
        </div>
        <div className="space-y-2">
          <Typography variant="h3">Visual Dashboard</Typography>
          <Typography variant="body" size="sm">
            Review sessions, events, and policies from a single interface.
          </Typography>
        </div>
      </div>

      {/* Divider + setup info */}
      <div className="space-y-3">
        <div className="h-px bg-neutral-200 dark:bg-neutral-800" />
        <Typography variant="body">
          This wizard will import your OpenClaw config, set your policy preset,
          configure server trust, and choose your verbosity preference. Takes
          about{" "}
          <Typography variant="body" weight="semibold" as="span">
            2 minutes
          </Typography>
          .
        </Typography>
      </div>

      {/* Connect step */}
      <div className="space-y-3">
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted">
          Select the clients you use. You can connect both.
        </Typography>
      </div>

      {/* Code example */}
      <div className="rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-4 space-y-2">
        <Typography variant="small" uppercase>
          settings.json
        </Typography>
        <pre className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">
          {JSON.stringify(
            { hooks: { PreToolUse: ["consentry hook"] } },
            null,
            2
          )}
        </pre>
        <Typography variant="muted" size="sm">
          Paste this into{" "}
          <Typography variant="code">~/.claude/settings.json</Typography>
        </Typography>
      </div>
    </div>
  ),
};

// ----------------------------------------------------------------------------
// Dashboard Composition
// ----------------------------------------------------------------------------
export const DashboardComposition: Story = {
  name: "Dashboard Section Layout",
  parameters: { controls: { hideNoControlsWarning: true } },
  render: () => (
    <div className="max-w-[624px] space-y-8">
      {/* Section header */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 items-start">
        <Typography variant="h2" weight="light" className="text-2xl pb-0">
          Pending Consents
        </Typography>
        <div className="md:col-span-2 md:border-l border-neutral-200 dark:border-neutral-800 md:pl-6">
          <Typography variant="muted" className="leading-relaxed">
            Events flagged as high risk in the past 48 hours based on your policy at the time.
          </Typography>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3">
        {[
          { label: "Pending Consents", value: "2", amber: true },
          { label: "Active Sessions", value: "1", amber: false },
          { label: "Active Servers", value: "3", amber: false },
        ].map((stat, i) => (
          <div key={i} className={`pb-10 ${i > 0 ? "pl-6 border-l border-neutral-200 dark:border-neutral-800" : "pr-6"}`}>
            <Typography variant="muted" className="text-xs mb-3">{stat.label}</Typography>
            <Typography variant="stat" className={stat.amber ? "text-amber-500" : ""}>
              {stat.value}
            </Typography>
          </div>
        ))}
      </div>
    </div>
  ),
};
