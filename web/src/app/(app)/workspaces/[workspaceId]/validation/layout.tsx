import { Suspense } from "react";

import { CaseShell } from "@/features/validation/case-shell";
import { Skeleton } from "@/ui/skeleton";

type Props = {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
};

function CaseFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export default async function CaseLayout({ children, params }: Props) {
  const { workspaceId } = await params;
  return (
    <Suspense fallback={<CaseFallback />}>
      <CaseShell workspaceId={workspaceId}>{children}</CaseShell>
    </Suspense>
  );
}
