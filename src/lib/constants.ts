import type {
  LoanStatus,
  ToolCategory,
  ToolCondition
} from "@convex/lib/types";

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  "power-tools": "Power Tools",
  garden: "Garden & Yard",
  kitchen: "Kitchen",
  camping: "Camping & Outdoor",
  automotive: "Automotive",
  other: "Other"
};

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  new: "New",
  "like-new": "Like New",
  good: "Good",
  fair: "Fair"
};

export const LOAN_STATUS_STYLES: Record<
  LoanStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className: "bg-amber-50 text-amber-800 border-amber-200"
  },
  approved: {
    label: "Approved",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200"
  },
  declined: {
    label: "Declined",
    className: "bg-rose-50 text-rose-800 border-rose-200"
  },
  returned: {
    label: "Returned",
    className: "bg-slate-100 text-slate-700 border-slate-200"
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200"
  }
};
