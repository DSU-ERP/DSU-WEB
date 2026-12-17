import { studentProfile } from "@/features/student/lib/server";
import { ProfileForm } from "@/features/student/components/ProfileForm";
import { PlacementMailSetting, type PlacementMail } from "@/features/student/components/PlacementMailSetting";
import { backendApi } from "@/shared/http/backend";
export default async function Page() {
  const initial = await studentProfile();
  // Older backends have no setting; the page still works.
  const mail = await backendApi<{ data: PlacementMail }>("/student/settings/placement-mail").catch(() => null);
  return (
    <>
      <ProfileForm initial={initial} />
      {mail && <PlacementMailSetting initial={mail.data} />}
    </>
  );
}
