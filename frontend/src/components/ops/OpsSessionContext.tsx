"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi, type OperatorSession } from "@/lib/api";

interface OpsSessionContextValue {
  operator: OperatorSession | null;
  authResolved: boolean;
  opsKey: string;
  setOpsKey: (value: string) => void;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const OpsSessionContext = createContext<OpsSessionContextValue | null>(null);

export function OpsSessionProvider({ children }: { children: ReactNode }) {
  const [operator, setOperator] = useState<OperatorSession | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [opsKey, setOpsKey] = useState("");

  const refreshSession = useCallback(async () => {
    try {
      const session = await authApi.me();
      setOperator(session);
    } catch {
      setOperator(null);
    } finally {
      setAuthResolved(true);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const signOut = useCallback(async () => {
    await authApi.logout().catch(() => {});
    setOperator(null);
  }, []);

  const value = useMemo(
    () => ({ operator, authResolved, opsKey, setOpsKey, refreshSession, signOut }),
    [operator, authResolved, opsKey, refreshSession, signOut]
  );

  return <OpsSessionContext.Provider value={value}>{children}</OpsSessionContext.Provider>;
}

export function useOpsSession() {
  const context = useContext(OpsSessionContext);
  if (!context) throw new Error("useOpsSession must be used within OpsSessionProvider");
  return context;
}
