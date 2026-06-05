import { useState, useRef, useEffect, useCallback } from "react";
import {
  Bot,
  Check,
  X,
  Upload,
  MoreVertical,
  FolderPlus,
  FolderMinus,
  Folder,
  Pencil,
  ChevronDown,
} from "lucide-react";
import * as RadixDropdownMenu from "@radix-ui/react-dropdown-menu";
import SectionHeader from "../../components/ui/SectionHeader";
import EmptyState from "../../components/ui/EmptyState";
import Card from "../../components/ui/Card";
import SidePanel from "../../components/ui/SidePanel";
import Modal from "../../components/ui/Modal";
import { Typography } from "../../components/ui/Typography";
import { useAgents, type Agent } from "../../hooks/useAgents";
import { useTimeFormat } from "../../context/TimeFormatContext";
import { parseDashboardTimestamp, formatServerName } from "../../lib/utils";
import { api } from "../../lib/api";

const MAX_ICON_BYTES = 50 * 1024;

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatLastSeen(
  value: string | null,
  formatTime: (d: Date) => string,
): string {
  if (!value) return "Never";
  const d = parseDashboardTimestamp(value);
  if (Number.isNaN(d.getTime())) return value;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) return `Today at ${formatTime(d)}`;
  if (diffDays === 1) return `Yesterday at ${formatTime(d)}`;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatFirstSeen(value: string | null): string {
  if (!value) return "—";
  const d = parseDashboardTimestamp(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("FileReader error"));
    reader.readAsDataURL(file);
  });
}

// ── Integration data ──────────────────────────────────────────────────────────

interface Integration {
  display_name: string;
  surface_kind: string | null;
  first_seen: string | null;
}

function isRemote(surface_kind: string | null) {
  return surface_kind === "remote_connector";
}

// ── Group data ────────────────────────────────────────────────────────────────

interface GroupData {
  name: string;
  icon: string | null;
  members: Agent[];
  integration_count: number;
  last_seen: string | null;
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function AgentAvatar({
  name,
  icon,
  size = "sm",
  onUploadClick,
}: {
  name: string;
  icon: string | null;
  size?: "sm" | "lg";
  onUploadClick?: () => void;
}) {
  const dim = size === "lg" ? "w-16 h-16" : "w-9 h-9";
  const iconDim = size === "lg" ? "w-7 h-7" : "w-[18px] h-[18px]";
  const uploadDim = size === "lg" ? "w-5 h-5" : "w-3.5 h-3.5";

  return (
    <div
      className={`relative group flex-shrink-0 ${dim} ${onUploadClick ? "cursor-pointer" : ""}`}
      onClick={onUploadClick}
    >
      {icon ? (
        <img
          src={icon}
          alt={name}
          className={`${dim} rounded-[4px] border border-neutral-100 dark:border-neutral-800 border-1 p-2 object-cover animate-[fade-in_0.3s_ease-out_both]`}
        />
      ) : (
        <div
          className={`${dim} rounded-[4px] bg-neutral-0 dark:bg-neutral-800 border border-neutral-100 border-1 flex items-center justify-center animate-[fade-in_0.3s_ease-out_both]`}
        >
          <Bot
            className={`${iconDim} text-neutral-500 dark:text-neutral-400`}
            strokeWidth={1.5}
          />
        </div>
      )}
      {onUploadClick && (
        <div className="absolute inset-0 rounded-[4px] flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <Upload className={`${uploadDim} text-white`} />
        </div>
      )}
    </div>
  );
}

// ── Inline alias editor (ungrouped agents) ────────────────────────────────────

function AliasEditor({
  agent,
  onSave,
}: {
  agent: Agent;
  onSave: (id: string, alias: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(agent.alias ?? "");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const startEdit = () => {
    setDraft(agent.alias ?? "");
    setEditing(true);
  };
  const cancel = () => {
    setDraft(agent.alias ?? "");
    setEditing(false);
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(agent.id, draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") void save();
    if (e.key === "Escape") cancel();
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={agent.name}
          className="w-full rounded border border-neutral-300 bg-white px-2 py-0.5 text-[12px] text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
        />
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-emerald-600 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          aria-label="Save"
        >
          <Check className="h-3 w-3" strokeWidth={2} />
        </button>
        <button
          onClick={cancel}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
          aria-label="Cancel"
        >
          <X className="h-3 w-3" strokeWidth={1.8} />
        </button>
      </div>
    );
  }

  return (
    <button onClick={startEdit} className="flex items-end gap-1.5 text-left">
      <span className="text-[14px] text-neutral-700 dark:text-neutral-300">
        {agent.alias ?? agent.name}
      </span>
      <span className="pb-[1px] text-[11px] text-neutral-400 dark:text-neutral-500">
        Edit
      </span>
    </button>
  );
}

// ── Inline group name editor ──────────────────────────────────────────────────

function GroupNameEditor({
  name,
  onRename,
}: {
  name: string;
  onRename: (newName: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const cancel = () => {
    setDraft(name);
    setEditing(false);
  };
  const save = async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === name) {
      cancel();
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await onRename(trimmed);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") void save();
    if (e.key === "Escape") cancel();
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full rounded border border-neutral-300 bg-white px-2 py-0.5 text-[12px] text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
        />
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-emerald-600 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          aria-label="Save"
        >
          <Check className="h-3 w-3" strokeWidth={2} />
        </button>
        <button
          onClick={cancel}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
          aria-label="Cancel"
        >
          <X className="h-3 w-3" strokeWidth={1.8} />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => {
        setDraft(name);
        setEditing(true);
      }}
      className="flex items-center gap-1.5 text-left"
    >
      <span className="text-[14px] text-neutral-600 dark:text-neutral-400">
        {name}
      </span>
      <Pencil
        className="h-3 w-3 text-neutral-400 flex-shrink-0"
        strokeWidth={1.5}
      />
    </button>
  );
}

// ── Agent detail side panel (ungrouped agents) ────────────────────────────────

function AgentDetailPanel({
  agent,
  onClose,
  onSave,
  onSetIcon,
  onRemoveIcon,
}: {
  agent: Agent | null;
  onClose: () => void;
  onSave: (id: string, alias: string) => Promise<void>;
  onSetIcon: (id: string, dataUrl: string) => Promise<void>;
  onRemoveIcon: (id: string) => Promise<void>;
}) {
  const { formatTime } = useTimeFormat();
  const [iconError, setIconError] = useState<string | null>(null);
  const [iconBusy, setIconBusy] = useState(false);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!agent) {
      setIntegrations([]);
      return;
    }
    api
      .get<Integration[]>(
        `/agents/${encodeURIComponent(agent.id)}/integrations`,
      )
      .then(setIntegrations)
      .catch(() => setIntegrations([]));
  }, [agent?.id]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!agent) return;
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (file.size > MAX_ICON_BYTES) {
      setIconError("Image must be under 50 KB.");
      return;
    }
    setIconError(null);
    setIconBusy(true);
    try {
      await onSetIcon(agent.id, await readAsDataUrl(file));
    } catch {
      setIconError("Upload failed. Please try again.");
    } finally {
      setIconBusy(false);
    }
  };

  const handleRemoveIcon = async () => {
    if (!agent) return;
    setIconError(null);
    setIconBusy(true);
    try {
      await onRemoveIcon(agent.id);
    } catch {
      setIconError("Could not remove icon.");
    } finally {
      setIconBusy(false);
    }
  };

  const panelTitle = agent ? (
    <Typography variant="h1" as="span" className="leading-none">
      {agent.alias ?? agent.name}
    </Typography>
  ) : (
    ""
  );

  return (
    <SidePanel open={!!agent} onClose={onClose} title={panelTitle} hideClose>
      {agent && (
        <div className="space-y-6">
          <div className="flex flex-col items-center gap-2 pt-1">
            <AgentAvatar
              name={agent.alias ?? agent.name}
              icon={agent.icon}
              size="lg"
              onUploadClick={() => !iconBusy && fileInputRef.current?.click()}
            />
            <div className="flex items-center gap-3 h-5">
              <button
                onClick={() => !iconBusy && fileInputRef.current?.click()}
                disabled={iconBusy}
                className="text-[12px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors disabled:opacity-40"
              >
                {agent.icon ? "Change icon" : "Add icon"}
              </button>
              {agent.icon && (
                <>
                  <span className="text-neutral-300 dark:text-neutral-700 select-none">
                    ·
                  </span>
                  <button
                    onClick={handleRemoveIcon}
                    disabled={iconBusy}
                    className="text-[12px] text-neutral-400 hover:text-red-500 dark:hover:text-red-400 transition-colors disabled:opacity-40"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
            <p className="text-[12px] text-red-500 h-4 leading-none">
              {iconError ?? ""}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <Typography
              variant="muted"
              className="text-[14px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Display name
            </Typography>
            <AliasEditor agent={agent} onSave={onSave} />

            {agent.alias && (
              <>
                <Typography
                  variant="muted"
                  className="text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
                >
                  Internal name
                </Typography>
                <Typography
                  variant="muted"
                  className=" text-neutral-600 dark:text-neutral-400"
                >
                  {agent.name}
                </Typography>
              </>
            )}

            <Typography
              variant="muted"
              className=" text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Last seen
            </Typography>
            <Typography
              variant="muted"
              className=" text-neutral-600 dark:text-neutral-400"
            >
              {formatLastSeen(agent.last_seen, formatTime)}
            </Typography>
          </div>

          <div className="pt-4">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <Typography
                variant="h2"
                as="h2"
                className="leading-none text-neutral-900 dark:text-neutral-100"
              >
                Connected surfaces
              </Typography>
              <span className="text-[13px] text-neutral-500 dark:text-neutral-400">
                {integrations.length}{" "}
                {integrations.length === 1 ? "surface" : "surfaces"}
              </span>
            </div>
            <div className="pl-4">
              {integrations.length === 0 ? (
                <Typography
                  variant="muted"
                  size="sm"
                  className="text-neutral-500 dark:text-neutral-400"
                >
                  No connected surfaces recorded.
                </Typography>
              ) : (
                <div className="space-y-4">
                  {integrations.map((item, i) => (
                    <div
                      key={i}
                      className="onboarding-reveal space-y-1"
                      style={{ ["--reveal-delay" as string]: `${i * 60}ms` }}
                    >
                      <Typography
                        variant="body"
                        weight="medium"
                        className="text-[14px] text-neutral-800 dark:text-neutral-200"
                      >
                        {formatServerName(item.display_name)}
                      </Typography>
                      <Typography
                        variant="muted"
                        size="sm"
                        className="text-neutral-500 dark:text-neutral-400"
                      >
                        {isRemote(item.surface_kind)
                          ? "Remote surface"
                          : "Local server"}{" "}
                        · First seen {formatFirstSeen(item.first_seen)}
                      </Typography>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </SidePanel>
  );
}

// ── Group detail side panel ───────────────────────────────────────────────────

interface MemberIntegrations {
  agent: Agent;
  integrations: Integration[];
}

function GroupDetailPanel({
  group,
  onClose,
  onRename,
  onRemoveMember,
  onSetIcon,
  onRemoveIcon,
}: {
  group: GroupData | null;
  onClose: () => void;
  onRename: (oldName: string, newName: string) => Promise<void>;
  onRemoveMember: (agentId: string) => Promise<void>;
  onSetIcon: (groupName: string, dataUrl: string) => Promise<void>;
  onRemoveIcon: (groupName: string) => Promise<void>;
}) {
  const { formatTime } = useTimeFormat();
  const [iconError, setIconError] = useState<string | null>(null);
  const [iconBusy, setIconBusy] = useState(false);
  const [memberIntegrations, setMemberIntegrations] = useState<
    MemberIntegrations[]
  >([]);
  const [openMemberId, setOpenMemberId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!group || group.members.length === 0) {
      setMemberIntegrations([]);
      return;
    }
    Promise.all(
      group.members.map((a) =>
        api
          .get<Integration[]>(
            `/agents/${encodeURIComponent(a.id)}/integrations`,
          )
          .catch(() => [] as Integration[])
          .then((integrations) => ({ agent: a, integrations })),
      ),
    ).then(setMemberIntegrations);
  }, [group?.name, group?.members.length]);

  useEffect(() => {
    if (!group || group.members.length === 0) {
      setOpenMemberId(null);
      return;
    }
    setOpenMemberId((current) => {
      if (!current) return null;
      if (group.members.some((member) => member.id === current)) {
        return current;
      }
      return null;
    });
  }, [group]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!group) return;
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (file.size > MAX_ICON_BYTES) {
      setIconError("Image must be under 50 KB.");
      return;
    }
    setIconError(null);
    setIconBusy(true);
    try {
      await onSetIcon(group.name, await readAsDataUrl(file));
    } catch {
      setIconError("Upload failed. Please try again.");
    } finally {
      setIconBusy(false);
    }
  };

  const handleRemoveIcon = async () => {
    if (!group) return;
    setIconError(null);
    setIconBusy(true);
    try {
      await onRemoveIcon(group.name);
    } catch {
      setIconError("Could not remove icon.");
    } finally {
      setIconBusy(false);
    }
  };

  const panelTitle = group ? (
    <Typography variant="h1" as="span" className="leading-none">
      {group.name}
    </Typography>
  ) : (
    ""
  );

  return (
    <SidePanel open={!!group} onClose={onClose} title={panelTitle} hideClose>
      {group && (
        <div className="space-y-6">
          {/* Icon */}
          <div className="flex flex-col items-center gap-2 pt-1">
            <AgentAvatar
              name={group.name}
              icon={group.icon}
              size="lg"
              onUploadClick={() => !iconBusy && fileInputRef.current?.click()}
            />
            <div className="flex items-center gap-3 h-5">
              <button
                onClick={() => !iconBusy && fileInputRef.current?.click()}
                disabled={iconBusy}
                className="text-[12px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors disabled:opacity-40"
              >
                {group.icon ? "Change icon" : "Add icon"}
              </button>
              {group.icon && (
                <>
                  <span className="text-neutral-300 dark:text-neutral-700 select-none">
                    ·
                  </span>
                  <button
                    onClick={handleRemoveIcon}
                    disabled={iconBusy}
                    className="text-[12px] text-neutral-400 hover:text-red-500 dark:hover:text-red-400 transition-colors disabled:opacity-40"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
            <p className="text-[12px] text-red-500 h-4 leading-none">
              {iconError ?? ""}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {/* Metadata */}
          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Name
            </Typography>
            <GroupNameEditor
              name={group.name}
              onRename={(newName) => onRename(group.name, newName)}
            />
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Last seen
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {formatLastSeen(group.last_seen, formatTime)}
            </Typography>
          </div>

          {/* Integrations grouped by member */}
          {memberIntegrations.length > 0 && (
            <div className="pt-6">
              <div className="mb-6 flex items-baseline justify-between gap-3">
                <Typography
                  variant="h2"
                  as="h2"
                  className="leading-none text-neutral-900 dark:text-neutral-100"
                >
                  Connected agents
                </Typography>
                <span className="text-[13px] text-neutral-500 dark:text-neutral-400">
                  {group.members.length}{" "}
                  {group.members.length === 1 ? "agent" : "agents"}
                </span>
              </div>
              <div className="space-y-3">
                {(() => {
                  let globalIdx = 0;
                  return memberIntegrations.map(({ agent, integrations }) => (
                    <div
                      key={agent.id}
                      className="border-b border-neutral-200 pb-3 last:border-b-0 last:pb-0 dark:border-neutral-800"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMemberId((current) =>
                            current === agent.id ? null : agent.id,
                          )
                        }
                        className="flex w-full items-start justify-between gap-4 py-1 text-left"
                      >
                        <div className="min-w-0">
                          <Typography
                            variant="muted"
                            className="text-[15px] text-neutral-700 dark:text-neutral-300"
                          >
                            {agent.name}
                          </Typography>
                          <Typography
                            variant="muted"
                            size="sm"
                            className="pt-1 text-neutral-500 dark:text-neutral-400"
                          >
                            {integrations.length === 0
                              ? "No connected surfaces recorded."
                              : `${integrations.length} ${integrations.length === 1 ? "surface" : "surfaces"} recorded.`}
                          </Typography>
                        </div>
                        <ChevronDown
                          className={`mt-1 h-4 w-4 flex-shrink-0 text-neutral-400 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
                            openMemberId === agent.id ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {openMemberId === agent.id && (
                        <div className="space-y-4 pt-4 pl-4">
                          {integrations.length === 0 ? (
                            <Typography
                              variant="muted"
                              size="sm"
                              className="text-neutral-500 dark:text-neutral-400"
                            >
                              No connected surfaces recorded.
                            </Typography>
                          ) : (
                            <div className="space-y-4">
                              {integrations.map((item, i) => {
                                const delay = globalIdx++ * 60;
                                return (
                                  <div
                                    key={i}
                                    className="onboarding-reveal space-y-1"
                                    style={{
                                      ["--reveal-delay" as string]: `${delay}ms`,
                                    }}
                                  >
                                    <Typography
                                      variant="body"
                                      weight="medium"
                                      className="text-[14px] text-neutral-800 dark:text-neutral-200"
                                    >
                                      {formatServerName(item.display_name)}
                                    </Typography>
                                    <Typography
                                      variant="muted"
                                      size="sm"
                                      className="text-neutral-500 dark:text-neutral-400"
                                    >
                                      {isRemote(item.surface_kind)
                                        ? "Remote surface"
                                        : "Local server"}{" "}
                                      · First seen{" "}
                                      {formatFirstSeen(item.first_seen)}
                                    </Typography>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <button
                            onClick={() => void onRemoveMember(agent.id)}
                            className="pt-1 text-[11px] uppercase tracking-[0.14em] text-neutral-500 transition-colors hover:text-red-500 dark:text-neutral-400 dark:hover:text-red-400"
                          >
                            Remove from group
                          </button>
                        </div>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ── Create-group modal ────────────────────────────────────────────────────────

function CreateGroupModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (name: string) => void;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue("");
      setTimeout(() => inputRef.current?.focus(), 160);
    }
  }, [open]);

  const submit = () => {
    const name = value.trim();
    if (!name) return;
    onConfirm(name);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Create group" size="sm">
      <div className="space-y-4">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") onClose();
          }}
          placeholder="e.g. AI agents"
          className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[13px] text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:focus:border-neutral-500"
        />
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-[13px] text-neutral-500 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!value.trim()}
            className="rounded-lg bg-neutral-900 px-3 py-1.5 text-[13px] text-white transition-colors hover:bg-neutral-700 disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            Create
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ── Group three-dot menu (on ungrouped agent cards) ───────────────────────────

const menuItemCls =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] outline-none transition-colors cursor-default select-none data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-800";

function GroupMenu({
  agent,
  allGroups,
  onSetGroup,
  open,
  onOpenChange,
}: {
  agent: Agent;
  allGroups: string[];
  onSetGroup: (id: string, group: string | null) => Promise<void>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      <RadixDropdownMenu.Root
        modal={false}
        open={open}
        onOpenChange={onOpenChange}
      >
        <RadixDropdownMenu.Trigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 opacity-0 transition-all group-hover:opacity-100 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-neutral-200 data-[state=open]:opacity-100 data-[state=open]:bg-neutral-100 dark:data-[state=open]:bg-neutral-700"
            aria-label="Group options"
          >
            <MoreVertical className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </RadixDropdownMenu.Trigger>

        <RadixDropdownMenu.Portal>
          <RadixDropdownMenu.Content
            onClick={(e) => e.stopPropagation()}
            forceMount
            sideOffset={4}
            align="end"
            collisionPadding={12}
            className="dropdown-surface-motion z-[400] min-w-[180px] overflow-hidden rounded-lg border border-neutral-200 bg-white p-1 shadow-lg outline-none dark:border-neutral-700 dark:bg-neutral-900"
          >
            {allGroups.length > 0 && (
              <>
                <p className="px-2.5 pb-1 pt-1.5 text-[11px] uppercase tracking-wide text-neutral-400 dark:text-neutral-600">
                  Move to group
                </p>
                {allGroups.map((g) => (
                  <RadixDropdownMenu.Item
                    key={g}
                    onSelect={() => void onSetGroup(agent.id, g)}
                    className={menuItemCls}
                  >
                    <Folder
                      className="h-3.5 w-3.5 flex-shrink-0 text-neutral-400"
                      strokeWidth={1.5}
                    />
                    <span className="text-neutral-700 dark:text-neutral-300">
                      {g}
                    </span>
                    {agent.group === g && (
                      <Check
                        className="ml-auto h-3 w-3 text-neutral-400"
                        strokeWidth={2}
                      />
                    )}
                  </RadixDropdownMenu.Item>
                ))}
                <RadixDropdownMenu.Separator className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
              </>
            )}

            <RadixDropdownMenu.Item
              onSelect={() => {
                onOpenChange(false);
                setCreateOpen(true);
              }}
              className={menuItemCls}
            >
              <FolderPlus
                className="h-3.5 w-3.5 flex-shrink-0 text-neutral-400"
                strokeWidth={1.5}
              />
              <span className="text-neutral-700 dark:text-neutral-300">
                {allGroups.length === 0 ? "Add to group" : "New group…"}
              </span>
            </RadixDropdownMenu.Item>

            {agent.group && (
              <>
                <RadixDropdownMenu.Separator className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
                <RadixDropdownMenu.Item
                  onSelect={() => void onSetGroup(agent.id, null)}
                  className={`${menuItemCls} text-neutral-500 dark:text-neutral-400`}
                >
                  <FolderMinus
                    className="h-3.5 w-3.5 flex-shrink-0"
                    strokeWidth={1.5}
                  />
                  <span>Remove from group</span>
                </RadixDropdownMenu.Item>
              </>
            )}
          </RadixDropdownMenu.Content>
        </RadixDropdownMenu.Portal>
      </RadixDropdownMenu.Root>

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onConfirm={(name) => void onSetGroup(agent.id, name)}
      />
    </>
  );
}

// ── Group card ────────────────────────────────────────────────────────────────

function GroupCard({
  group,
  onSelect,
}: {
  group: GroupData;
  onSelect: (g: GroupData) => void;
}) {
  const { formatTime } = useTimeFormat();

  return (
    <Card
      hover
      onClick={() => onSelect(group)}
      className="dark:bg-neutral-900 dark:border-neutral-800 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between mb-3">
          <AgentAvatar name={group.name} icon={group.icon} />
          <span className="text-[11px] text-neutral-400 dark:text-neutral-600 mt-0.5 leading-none">
            {group.members.length}{" "}
            {group.members.length === 1 ? "agent" : "agents"}
          </span>
        </div>
        <Typography
          variant="body"
          weight="medium"
          className="text-neutral-900 dark:text-neutral-100 text-sm mb-0.5"
        >
          {group.name}
        </Typography>
        <Typography
          variant="muted"
          size="sm"
          className="text-xs leading-relaxed"
        >
          {group.members.length}{" "}
          {group.members.length === 1 ? "agent" : "agents"}
        </Typography>
      </div>
      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <Typography variant="muted" size="sm" className="text-xs">
            Last seen
          </Typography>
          <Typography variant="muted" size="sm" className="text-xs">
            {formatLastSeen(group.last_seen, formatTime)}
          </Typography>
        </div>
      </div>
    </Card>
  );
}

// ── Ungrouped agent card ──────────────────────────────────────────────────────

function AgentCard({
  agent,
  allGroups,
  onSelect,
  onSetGroup,
}: {
  agent: Agent;
  allGroups: string[];
  onSelect: (agent: Agent) => void;
  onSetGroup: (id: string, group: string | null) => Promise<void>;
}) {
  const { formatTime } = useTimeFormat();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <Card
      hover
      onClick={() => onSelect(agent)}
      className="group dark:bg-neutral-900 dark:border-neutral-800 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between mb-3">
          <AgentAvatar name={agent.alias ?? agent.name} icon={agent.icon} />
          <div className="grid">
            <span
              className={`col-start-1 row-start-1 self-start justify-self-end text-[11px] text-neutral-400 dark:text-neutral-600 mt-0.5 leading-none whitespace-nowrap transition-opacity duration-150 ${menuOpen ? "opacity-0" : "group-hover:opacity-0"}`}
            >
              {agent.integration_count}{" "}
              {agent.integration_count === 1 ? "integration" : "integrations"}
            </span>
            <div className="col-start-1 row-start-1 self-start justify-self-end">
              <GroupMenu
                agent={agent}
                allGroups={allGroups}
                onSetGroup={onSetGroup}
                open={menuOpen}
                onOpenChange={setMenuOpen}
              />
            </div>
          </div>
        </div>
        <Typography
          variant="body"
          weight="medium"
          className="text-neutral-900 dark:text-neutral-100 text-sm mb-0.5"
        >
          {agent.alias ?? agent.name}
        </Typography>
        <Typography
          variant="muted"
          size="sm"
          className="text-xs leading-relaxed"
        >
          {agent.alias ? agent.name : "No display name set"}
        </Typography>
      </div>
      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <Typography variant="muted" size="sm" className="text-xs">
            Last seen
          </Typography>
          <Typography variant="muted" size="sm" className="text-xs">
            {formatLastSeen(agent.last_seen, formatTime)}
          </Typography>
        </div>
      </div>
    </Card>
  );
}

// ── Tab root ──────────────────────────────────────────────────────────────────

export default function AgentsTab() {
  const {
    agents,
    loading,
    setAlias,
    setIcon,
    removeIcon,
    setGroup,
    renameGroup,
  } = useAgents();
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<GroupData | null>(null);
  const [groupMeta, setGroupMeta] = useState<
    Record<string, { icon: string | null }>
  >({});

  const allGroupNames = [
    ...new Set(agents.map((a) => a.group).filter((g): g is string => !!g)),
  ].sort();
  const groupNamesKey = allGroupNames.join(",");

  const fetchGroupMeta = useCallback(async () => {
    try {
      const list =
        await api.get<Array<{ name: string; icon: string | null }>>("/groups");
      const map: Record<string, { icon: string | null }> = {};
      for (const g of list) map[g.name] = { icon: g.icon };
      setGroupMeta(map);
    } catch {}
  }, []);

  useEffect(() => {
    void fetchGroupMeta();
  }, [fetchGroupMeta, groupNamesKey]);

  const setGroupIcon = async (groupName: string, dataUrl: string) => {
    await api.put(`/groups/${encodeURIComponent(groupName)}/icon`, {
      icon: dataUrl,
    });
    setGroupMeta((prev) => ({ ...prev, [groupName]: { icon: dataUrl } }));
  };

  const removeGroupIcon = async (groupName: string) => {
    await api.del(`/groups/${encodeURIComponent(groupName)}/icon`);
    setGroupMeta((prev) => ({ ...prev, [groupName]: { icon: null } }));
  };

  const groups: GroupData[] = allGroupNames.map((name) => {
    const members = agents.filter((a) => a.group === name);
    return {
      name,
      icon: groupMeta[name]?.icon ?? null,
      members,
      integration_count: members.reduce(
        (sum, a) => sum + a.integration_count,
        0,
      ),
      last_seen: members.reduce<string | null>((max, a) => {
        if (!a.last_seen) return max;
        if (!max) return a.last_seen;
        return a.last_seen > max ? a.last_seen : max;
      }, null),
    };
  });

  const ungrouped = agents.filter((a) => !a.group);

  const openGroup = selectedGroup
    ? (groups.find((g) => g.name === selectedGroup.name) ?? null)
    : null;

  const openAgent = selectedAgent
    ? (agents.find((a) => a.id === selectedAgent.id) ?? null)
    : null;

  useEffect(() => {
    if (selectedGroup && !openGroup) setSelectedGroup(null);
  }, [selectedGroup, openGroup]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <span className="text-[13px] text-neutral-500 dark:text-neutral-400">
          Loading agents…
        </span>
      </div>
    );
  }

  if (agents.length === 0) {
    return (
      <EmptyState
        size="lg"
        title="No agents yet"
        description="Agents will appear here after they connect to a Consentry-protected server or connector."
      />
    );
  }

  const hasGroups = groups.length > 0;
  const hasUngrouped = ungrouped.length > 0;

  return (
    <>
      <div className="space-y-12">
        <SectionHeader
          title="Agents"
          description="Agents that have connected to Consentry. Click a card to set a custom icon or display name."
          ruled={false}
        />

        {hasGroups && (
          <section className="space-y-5">
            <div>
              <Typography
                variant="small"
                uppercase
                className="mb-1 tracking-wider pb-2"
              >
                Grouped
              </Typography>
              <Typography variant="muted" size="sm">
                Grouped agents share a display name and icon across the
                application.
              </Typography>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {groups.map((group) => (
                <GroupCard
                  key={group.name}
                  group={group}
                  onSelect={setSelectedGroup}
                />
              ))}
            </div>
          </section>
        )}

        {hasUngrouped && (
          <section className="space-y-5">
            {hasGroups && (
              <div>
                <Typography
                  variant="small"
                  uppercase
                  className="mb-1 tracking-wider pb-2"
                >
                  Individual
                </Typography>
                <Typography variant="muted" size="sm">
                  These agents have not been added to a group yet.
                </Typography>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ungrouped.map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  allGroups={allGroupNames}
                  onSelect={setSelectedAgent}
                  onSetGroup={setGroup}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <GroupDetailPanel
        group={openGroup}
        onClose={() => setSelectedGroup(null)}
        onRename={renameGroup}
        onRemoveMember={(agentId) => setGroup(agentId, null)}
        onSetIcon={setGroupIcon}
        onRemoveIcon={removeGroupIcon}
      />

      <AgentDetailPanel
        agent={openAgent}
        onClose={() => setSelectedAgent(null)}
        onSave={setAlias}
        onSetIcon={setIcon}
        onRemoveIcon={removeIcon}
      />
    </>
  );
}
