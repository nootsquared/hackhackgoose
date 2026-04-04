"use client";

/**
 * Providers — wraps the app with all client-side context providers.
 * Imported in the root layout (which is a server component) to keep
 * the layout itself free of "use client".
 */

import { SimulationProvider } from "@/lib/SimulationContext";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return <SimulationProvider>{children}</SimulationProvider>;
}
