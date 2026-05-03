import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { formatLabel } from "../../lib/utils";
import RiskBadge, { RiskLevel } from "../../components/ui/RiskBadge";
import { Typography } from "../../components/ui/Typography";
import Button from "../../components/ui/Button";
import DropdownMenu from "../../components/ui/DropdownMenu";

export interface PolicyRule {
  rule: string;
  riskCategory: string;
  riskLevel: string;
  reason: string;
}

export interface ConsentRow {
  timestamp: string;
  tool: string;
  risk: RiskLevel;
  summary?: string;
  status?: string;
  scope?: string;
  resolvedAt?: string;
  riskCategory?: string;
  riskSubtype?: string;
  policyRulesCount?: number;
  policyRules?: PolicyRule[];
  agent?: string;
  agentId?: string;
  triggerSource?: string;
  declaredIntent?: string;
  intentMatch?: boolean;
  intentMatchReason?: string;
  id?: string;
  reason?: string;
}

const RESOLUTION_OPTIONS = [
  { label: "Approve once", value: "approve_once" },
  { label: "Approve for session", value: "approve_session" },
  { label: "Deny", value: "deny" },
];

function SortChevron() {
  return (
    <ChevronDown className="inline w-3 h-3 ml-0.5 opacity-50" strokeWidth={1.5} />
  );
}

const thBase = "pb-2.5 pr-4 text-left whitespace-nowrap";

interface ConsentTableProps {
  rows: ConsentRow[];
  onRowClick?: (row: ConsentRow) => void;
}

export default function ConsentTable({ rows, onRowClick }: ConsentTableProps) {
  const [checked, setChecked] = useState<Set<number>>(
    () => new Set(rows.map((_, i) => i)),
  );
  const [resolution, setResolution] = useState(RESOLUTION_OPTIONS[0].value);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const allChecked = checked.size === rows.length;
  const someChecked = checked.size > 0 && checked.size < rows.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  const toggleAll = () => {
    setChecked(allChecked ? new Set() : new Set(rows.map((_, i) => i)));
  };

  const toggleRow = (i: number) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800">
              <th className="pb-2.5 pr-4 w-8">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allChecked}
                  onChange={toggleAll}
                  className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"
                />
              </th>
              <Typography variant="small" uppercase as="th" className={`${thBase} min-w-[120px]`}>
                Timestamp <SortChevron />
              </Typography>
              <Typography variant="small" uppercase as="th" className={thBase}>
                Tool <SortChevron />
              </Typography>
              <Typography variant="small" uppercase as="th" className={thBase}>
                Risk <SortChevron />
              </Typography>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                onClick={() => onRowClick?.(row)}
                className={`hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors cursor-pointer${i < rows.length - 1 ? " border-b border-neutral-100 dark:border-neutral-800/60" : ""}`}
              >
                <td className="py-3 pr-4">
                  <input
                    type="checkbox"
                    checked={checked.has(i)}
                    onChange={() => toggleRow(i)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"
                  />
                </td>
                <td className="py-3 pr-4 text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  {row.timestamp}
                </td>
                <td className="py-3 pr-4 text-sm text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                  {formatLabel(row.tool)}
                </td>
                <td className="py-3 pr-4 whitespace-nowrap">
                  <RiskBadge risk={row.risk} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800" />

      <div className="mt-3 flex items-center justify-between gap-3">
        <Typography variant="muted" size="sm">
          {checked.size} of {rows.length} selected
        </Typography>
        <div className="flex items-center gap-2">
          <DropdownMenu
            value={resolution}
            options={RESOLUTION_OPTIONS}
            onChange={setResolution}
          />
          <Button variant="primary" size="sm" disabled={checked.size === 0} onClick={() => {}}>
            Save{checked.size > 0 ? ` ${checked.size}` : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}
