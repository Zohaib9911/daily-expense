import { requirePageRole } from "@/lib/auth-helpers";
import { todayKarachi } from "@/lib/dates";
import { PERSONAL_ENTRY_TYPES } from "@/lib/validation/personal";
import FreshOnVisit from "@/components/FreshOnVisit";
import PersonalEntryForm from "../PersonalEntryForm";

export const metadata = { title: "Personal entry" };

export default async function NewPersonalEntryPage({ searchParams }) {
  const sp = await searchParams;
  await requirePageRole(["admin"]); // owner only
  const t = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const type = PERSONAL_ENTRY_TYPES.includes(t) ? t : "expense";
  return (
    <FreshOnVisit resetKey={type}>
      <PersonalEntryForm initialType={type} today={todayKarachi()} />
    </FreshOnVisit>
  );
}
