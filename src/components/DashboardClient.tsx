"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import {
  Wrench,
  Plus,
  BadgeCheck,
  Shield,
  Trash2,
  Pencil,
  CheckCircle2,
  XCircle,
  RotateCcw
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TOOL_CATEGORIES, type ToolCategory } from "@convex/lib/types";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  LOAN_STATUS_STYLES
} from "@/lib/constants";
import { AutomationBadge } from "./AutomationBadge";
import { ToolFormModal, type ToolFormValues } from "./ToolFormModal";
import { BorrowRequestModal } from "./BorrowRequestModal";
import { useRuntimeConfig } from "./Providers";

type TabKey = "all" | "mine" | "requests" | "incoming" | "admin";

function AuthenticatedDashboard() {
  const ensureCurrentUser = useMutation(api.users.ensureCurrentUser);
  const [synced, setSynced] = useState(false);
  const [tab, setTab] = useState<TabKey>("all");
  const [categoryFilter, setCategoryFilter] = useState<ToolCategory | "all">(
    "all"
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTool, setEditingTool] = useState<{
    id: Id<"tools">;
    values: ToolFormValues;
  } | null>(null);
  const [borrowingTool, setBorrowingTool] = useState<{
    id: Id<"tools">;
    name: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ensureCurrentUser()
      .then(() => {
        if (active) setSynced(true);
      })
      .catch(() => {
        if (active) setSynced(true);
      });
    return () => {
      active = false;
    };
  }, [ensureCurrentUser]);

  const me = useQuery(api.users.getMe);
  const allTools = useQuery(
    api.tools.listAll,
    synced
      ? categoryFilter === "all"
        ? {}
        : { category: categoryFilter }
      : "skip"
  );
  const myTools = useQuery(api.tools.listMine, synced ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, synced ? {} : "skip");
  const incomingRequests = useQuery(
    api.loans.listIncomingRequests,
    synced ? {} : "skip"
  );

  const isAdmin = me?.role === "admin";
  const adminLoans = useQuery(
    api.loans.listAllAdmin,
    synced && isAdmin ? {} : "skip"
  );
  const adminLenders = useQuery(
    api.users.listLendersAdmin,
    synced && isAdmin ? {} : "skip"
  );
  const adminEvents = useQuery(
    api.automation.listRecentEventsAdmin,
    synced && isAdmin ? {} : "skip"
  );

  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const adminRemoveTool = useMutation(api.tools.adminRemove);
  const createRequest = useMutation(api.loans.createRequest);
  const approveLoan = useMutation(api.loans.approve);
  const declineLoan = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const cancelRequest = useMutation(api.loans.cancelRequest);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  async function runAction(fn: () => Promise<unknown>) {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "all", label: "All Tools", count: allTools?.length },
    { key: "mine", label: "My Listings", count: myTools?.length },
    { key: "requests", label: "My Requests", count: myRequests?.length },
    {
      key: "incoming",
      label: "Incoming Requests",
      count: incomingRequests?.filter((r) => r.status === "pending").length
    },
    ...(isAdmin ? [{ key: "admin" as const, label: "Admin Panel" }] : [])
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                LendLoop
              </span>
              <p className="text-xs text-slate-500">
                Borrow what you need. Lend what you don&apos;t.
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {me && (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="text-xs font-medium text-slate-700">
                  {me.name}
                </span>
                {me.trustedLender && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Trusted Lender
                  </span>
                )}
                {me.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                    <Shield className="h-3.5 w-3.5" />
                    Admin
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              List a Tool
            </button>
            <UserButton afterSignOutUrl="/" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                tab === t.key
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              {t.label}
              {typeof t.count === "number" && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    tab === t.key
                      ? "bg-emerald-700 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {actionError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {actionError}
          </div>
        )}

        {tab === "all" && (
          <section className="mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Neighborhood Tools
              </h2>
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as ToolCategory | "all")
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="all">All Categories</option>
                {TOOL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(allTools ?? []).map((tool) => (
                <article
                  key={tool._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {CATEGORY_LABELS[tool.category]}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "Borrowed"}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-semibold text-slate-900">
                      {tool.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Condition: {CONDITION_LABELS[tool.condition]}
                    </p>
                    <p className="mt-2 text-sm text-slate-600">
                      {tool.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>{tool.ownerName}</span>
                      {tool.ownerTrustedLender && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          Trusted
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!tool.isMine && tool.isAvailable && (
                        <button
                          type="button"
                          onClick={() =>
                            setBorrowingTool({ id: tool._id, name: tool.name })
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Request
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          title="Admin: remove listing"
                          onClick={() =>
                            runAction(() =>
                              adminRemoveTool({ toolId: tool._id })
                            )
                          }
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "mine" && (
          <section className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                My Listings
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tool
              </button>
            </div>

            {(myTools ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                You haven&apos;t listed any tools yet.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {(myTools ?? []).map((tool) => (
                  <div
                    key={tool._id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-slate-900">
                          {tool.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {CATEGORY_LABELS[tool.category]} ·{" "}
                          {CONDITION_LABELS[tool.condition]}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "Borrowed"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      {tool.description}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTool({
                            id: tool._id,
                            values: {
                              name: tool.name,
                              category: tool.category,
                              condition: tool.condition,
                              description: tool.description
                            }
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(() => removeTool({ toolId: tool._id }))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "requests" && (
          <section className="mt-6 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              My Borrow Requests
            </h2>
            {(myRequests ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No borrow requests yet.
              </div>
            ) : (
              (myRequests ?? []).map((req) => {
                const badge = LOAN_STATUS_STYLES[req.status];
                return (
                  <div
                    key={req._id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {req.toolName}
                        </h3>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Lender: {req.lenderName} · {req.startDate} →{" "}
                        {req.endDate}
                      </p>
                      <div className="mt-2">
                        <AutomationBadge event={req.lastAutomationEvent} />
                      </div>
                    </div>

                    {req.status === "pending" && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(() => cancelRequest({ loanId: req._id }))
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {tab === "incoming" && (
          <section className="mt-6 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Incoming Requests on Your Tools
            </h2>
            {(incomingRequests ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No incoming requests yet.
              </div>
            ) : (
              (incomingRequests ?? []).map((req) => {
                const badge = LOAN_STATUS_STYLES[req.status];
                return (
                  <div
                    key={req._id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {req.toolName}
                        </h3>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Borrower: {req.borrowerName} · {req.startDate} →{" "}
                        {req.endDate}
                      </p>
                      {req.note && (
                        <p className="mt-1 text-xs italic text-slate-600">
                          &ldquo;{req.note}&rdquo;
                        </p>
                      )}
                      <div className="mt-2">
                        <AutomationBadge event={req.lastAutomationEvent} />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {req.status === "pending" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => approveLoan({ loanId: req._id }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() => declineLoan({ loanId: req._id }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Decline
                          </button>
                        </>
                      )}
                      {req.status === "approved" && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() => markReturned({ loanId: req._id }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Mark Returned
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {tab === "admin" && isAdmin && (
          <section className="mt-6 space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Lenders &amp; Trusted Lender Status
              </h2>
              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Listings</th>
                      <th className="px-4 py-3">Trusted Lender</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(adminLenders ?? []).map((u) => (
                      <tr key={u._id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {u.name}
                          </div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 text-xs uppercase text-slate-600">
                          {u.role}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {u.toolCount}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                setTrustedLender({
                                  userId: u._id,
                                  trustedLender: !u.trustedLender
                                })
                              )
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                              u.trustedLender
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {u.trustedLender
                              ? "Trusted Lender ✓"
                              : "Mark Trusted"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                All Loans Across Neighborhood
              </h2>
              <div className="mt-3 space-y-2">
                {(adminLoans ?? []).map((loan) => {
                  const badge = LOAN_STATUS_STYLES[loan.status];
                  return (
                    <div
                      key={loan._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">
                            {loan.toolName}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {loan.borrowerName} borrowing from {loan.lenderName} ·{" "}
                          {loan.startDate} → {loan.endDate}
                        </p>
                      </div>
                      <AutomationBadge event={loan.lastAutomationEvent} />
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Recent Automation &amp; Error Events
              </h2>
              <div className="mt-3 space-y-2">
                {(adminEvents ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No automation events recorded yet.
                  </p>
                ) : (
                  (adminEvents ?? []).map((evt) => (
                    <div
                      key={evt._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">
                          {evt.workflowName}
                        </span>
                        <span className="mx-2 text-slate-400">·</span>
                        <span className="text-slate-600">{evt.summary}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">
                        {evt.idempotencyKey}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {showCreateModal && (
        <ToolFormModal
          title="List a Tool"
          onClose={() => setShowCreateModal(false)}
          onSubmit={async (values) => {
            await createTool(values);
          }}
        />
      )}

      {editingTool && (
        <ToolFormModal
          title="Edit Tool"
          initial={editingTool.values}
          onClose={() => setEditingTool(null)}
          onSubmit={async (values) => {
            await updateTool({ toolId: editingTool.id, ...values });
          }}
        />
      )}

      {borrowingTool && (
        <BorrowRequestModal
          toolName={borrowingTool.name}
          onClose={() => setBorrowingTool(null)}
          onSubmit={async (values) => {
            await createRequest({ toolId: borrowingTool.id, ...values });
          }}
        />
      )}
    </div>
  );
}

export function DashboardClient() {
  const { clerkConfigured, convexConfigured } = useRuntimeConfig();

  if (!clerkConfigured || !convexConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-amber-200 bg-white p-6 text-sm text-slate-700 shadow-sm">
          <h1 className="text-base font-semibold text-slate-900">
            Configure Clerk &amp; Convex to open the Dashboard
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Copy <code>.env.example</code> to <code>.env.local</code>, add your
            Clerk keys and Convex URL, and run <code>npx convex dev</code>.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block text-xs font-semibold text-emerald-700 hover:underline"
          >
            ← Back to Public Board
          </Link>
        </div>
      </div>
    );
  }

  return <AuthenticatedDashboard />;
}
