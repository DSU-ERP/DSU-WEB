import { placementRankingStudent, placementRecord, placementStudentIntelligence } from "@/features/placement/lib/server";
import { CampusError } from "@/shared/http/errors";
import type { Row } from "@/features/placement/lib/types";
import { StudentProfile } from "./StudentProfile";
import { RankingBreakdown, VerifiedTopics } from "./StudentsRanking";
import { IntelligenceProfile, IntelligenceUnavailable } from "./UnifiedProfile";

const attempt = <T,>(read: Promise<T>) =>
  read.then(
    (value) => ({ value, error: "" }),
    (error: unknown) => {
      if (!(error instanceof CampusError)) throw error;
      return { value: null, error: error.message };
    },
  );

/**
 * Loads and shows one student. If the skills or ranking service fails, the
 * recorded profile still shows, with the reason in that part's place.
 */
export async function StudentRecord({ id }: { id: string }) {
  const [student, ranking, intelligence] = await Promise.all([
    placementRecord<Row>("student", { id }),
    attempt(placementRankingStudent(id)),
    attempt(placementStudentIntelligence(id)),
  ]);
  return (
    <StudentProfile
      student={student}
      topics={<VerifiedTopics topics={ranking.value?.topics ?? null} error={ranking.error} />}
      more={
        <>
          {ranking.value && (
            <details className="erp-panel po-student-more">
              <summary>Rankings and how the scores are made</summary>
              <RankingBreakdown data={ranking.value} />
            </details>
          )}
          <details className="erp-panel po-student-more">
            <summary>Skills and coding profiles</summary>
            {intelligence.value ? <IntelligenceProfile profile={intelligence.value} /> : <IntelligenceUnavailable message={intelligence.error} />}
          </details>
        </>
      }
    />
  );
}
