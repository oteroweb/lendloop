"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { Wrench, ArrowRight, ShieldCheck, Lock } from "lucide-react";
import { api } from "@convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/constants";
import { useRuntimeConfig } from "./Providers";
import type { PublicToolSummary } from "@convex/lib/types";

function PublicToolGrid({ tools }: { tools: PublicToolSummary[] }) {
  if (tools.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-700">
          No tools are currently available on the public board.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Sign in to list the first tool in your neighborhood.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <article
          key={tool.id}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300"
        >
          <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
            {CATEGORY_LABELS[tool.category]}
          </span>
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            {tool.name}
          </h3>
        </article>
      ))}
    </div>
  );
}

function LivePublicTools() {
  const tools = useQuery(api.tools.listPublicAvailable);
  if (tools === undefined) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
    );
  }
  return <PublicToolGrid tools={tools} />;
}

export function PublicBoard() {
  const { clerkConfigured, convexConfigured } = useRuntimeConfig();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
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
          </div>

          <div className="flex items-center gap-3">
            {clerkConfigured ? (
              <>
                <SignedOut>
                  <Link
                    href="/sign-in"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    Sign in to lend or borrow
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </SignedOut>
                <SignedIn>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    Open Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <UserButton afterSignOutUrl="/" />
                </SignedIn>
              </>
            ) : (
              <Link
                href="/sign-in"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
              >
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <section className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-slate-50 p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Neighborhood Tool Board
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Browse available neighborhood tools below. To protect member
            privacy, the public board displays only tool names and categories.
            Sign in to see descriptions, check Trusted Lender status, list your
            own tools, or request a loan.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-emerald-600" />
              Privacy-first public view (name &amp; category only)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Role-based access &amp; automated return reminders
            </span>
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Available Tools
            </h2>
            <span className="text-xs text-slate-500">
              Read-only public preview
            </span>
          </div>

          {clerkConfigured && convexConfigured ? (
            <LivePublicTools />
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <p className="font-semibold">Local backend not connected yet</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                Configure <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
                <code>NEXT_PUBLIC_CONVEX_URL</code> in <code>.env.local</code>{" "}
                and run <code>npx convex dev</code> to stream live tools from
                Convex&apos;s <code>tools.listPublicAvailable</code> query.
              </p>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        LendLoop — Neighborhood Tool Lending Board
      </footer>
    </div>
  );
}
