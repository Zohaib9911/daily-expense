import { requirePageRole } from "@/lib/auth-helpers";
import { todayKarachi } from "@/lib/dates";
import { WRITER_ROLES } from "@/lib/nav";
import { getPartnerNames } from "@/lib/partners";
import { PARTNER_ENTRY_TYPES } from "@/lib/validation/partner";
import FreshOnVisit from "@/components/FreshOnVisit";
import PartnerEntryForm from "../PartnerEntryForm";

export const metadata = { title: "Partner entry" };

export default async function NewPartnerEntryPage({ searchParams }) {
  const sp = await searchParams;
  const user = await requirePageRole(WRITER_ROLES);
  const names = await getPartnerNames();
  const t = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const type = PARTNER_ENTRY_TYPES.includes(t) ? t : "expense";
  // A starting guess only (the owner is the first partner, the manager the second); the user still taps the partner.
  const defaultPartner = user.role === "admin" ? "a" : "b";

  return (
    <FreshOnVisit resetKey={type}>
      <PartnerEntryForm names={names} initialType={type} defaultPartner={defaultPartner} today={todayKarachi()} />
    </FreshOnVisit>
  );
}
