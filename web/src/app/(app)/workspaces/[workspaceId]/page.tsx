import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ workspaceId: string }>;
};

/** Case home is the evidence workbench — assumptions/experiments live there. */
export default async function WorkspaceDetailPage({ params }: Props) {
  const { workspaceId } = await params;
  redirect(`/workspaces/${workspaceId}/validation`);
}
