import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";

// O dashboard permanece montado; cada rota (children) abre como janela por cima.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <DashboardView />
      {children}
    </AppShell>
  );
}
