import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ workspaceId: string }>;
};

/** Alias kept for old links / README; Reviews live at /judges. */
export default async function ReviewsRedirectPage({ params }: Props) {
  const { workspaceId } = await params;
  redirect(`/workspaces/${workspaceId}/judges`);
}
