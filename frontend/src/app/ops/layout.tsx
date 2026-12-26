import { OpsSessionProvider } from "@/components/ops/OpsSessionContext";
import { OpsShell } from "@/components/ops/OpsShell";

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return (
    <OpsSessionProvider>
      <OpsShell>{children}</OpsShell>
    </OpsSessionProvider>
  );
}
