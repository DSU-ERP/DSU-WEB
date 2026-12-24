import Link from "next/link";
import { competencyTestingEnabled } from "@/features/competency/server";
import { notFound } from "next/navigation";
import { officerSession } from "@/features/placement/lib/server";
import { StudentRecord } from "@/features/placement/components/StudentRecord";

// Everything recorded about one student: details, placement, verified topics.
export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  await officerSession();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return (
    <>
      <Link href="/placement/students-ranking" className="erp-back">
        ← Students
      </Link>
      <StudentRecord id={id} />
      {competencyTestingEnabled() && (
        <Link href={`/placement/talent-intelligence?student=${id}`} className="erp-secondary">
          Review competency evidence and role alignment
        </Link>
      )}
    </>
  );
}
