"use client";

import React from "react";
import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { useRuntimeConfig } from "@/components/Providers";

export default function SignInPage() {
  const { clerkConfigured } = useRuntimeConfig();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4">
      <Link
        href="/"
        className="mb-6 text-sm font-semibold text-emerald-700 hover:underline"
      >
        ← Back to LendLoop
      </Link>
      {clerkConfigured ? (
        <SignIn forceRedirectUrl="/dashboard" />
      ) : (
        <div className="max-w-md rounded-xl border border-amber-200 bg-white p-6 text-sm text-slate-700 shadow-sm">
          <h1 className="text-base font-semibold text-slate-900">
            Clerk not configured
          </h1>
          <p className="mt-2 text-xs text-slate-600">
            Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
            <code>CLERK_SECRET_KEY</code> in <code>.env.local</code> to enable
            authentication.
          </p>
        </div>
      )}
    </div>
  );
}
