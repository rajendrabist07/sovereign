import { RunTimeline } from "@/components/run-timeline";

export const metadata = { title: "Run" };

export default async function RunPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RunTimeline runId={id} />;
}
