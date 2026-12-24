import { notFound, redirect } from "next/navigation";

// Rankings now open the student's own page; older links and bookmarks still work.
export default async function StudentRankingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  redirect(`/placement/students/${id}`);
}
