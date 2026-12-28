"use client";

import React, { createContext, useContext, useMemo } from "react";
import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";

interface RuntimeConfig {
  clerkConfigured: boolean;
  convexConfigured: boolean;
}

const RuntimeConfigContext = createContext<RuntimeConfig>({
  clerkConfigured: false,
  convexConfigured: false
});

export function useRuntimeConfig() {
  return useContext(RuntimeConfigContext);
}

function ConvexBridge({
  convexUrl,
  children
}: {
  convexUrl: string;
  children: React.ReactNode;
}) {
  const client = useMemo(() => new ConvexReactClient(convexUrl), [convexUrl]);
  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL || "";

  const clerkConfigured = Boolean(clerkKey && !clerkKey.includes("replace_me"));
  const convexConfigured = Boolean(
    convexUrl && !convexUrl.includes("your-deployment")
  );

  const value = useMemo(
    () => ({ clerkConfigured, convexConfigured }),
    [clerkConfigured, convexConfigured]
  );

  let content = children;
  if (clerkConfigured && convexConfigured) {
    content = (
      <ClerkProvider publishableKey={clerkKey}>
        <ConvexBridge convexUrl={convexUrl}>{children}</ConvexBridge>
      </ClerkProvider>
    );
  } else if (clerkConfigured) {
    content = <ClerkProvider publishableKey={clerkKey}>{children}</ClerkProvider>;
  }

  return (
    <RuntimeConfigContext.Provider value={value}>
      {content}
    </RuntimeConfigContext.Provider>
  );
}
