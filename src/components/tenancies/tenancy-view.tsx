import { ArrowLeft, BadgeCheck, CalendarX, ExternalLink, House, MapPin, MessagesSquare, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { MaintenanceRow, RentPaymentRow, TenancyInfoRow, TenancyPapersRow } from "@/types/database";
import { nameInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormSuccessStatic } from "@/components/ui/success-note";
import { OfferTerms } from "@/components/offers/offer-terms";
import { PhoneLinks } from "@/components/requests/phone-links";
import type { AdBillingHints, TenancyRentExtras } from "@/lib/data/rent";
import { TenancyBoardCard } from "@/components/board/tenancy-board-card";
import { MaintenanceSection } from "@/components/maintenance/maintenance-section";
import { PapersCard } from "@/components/papers/papers-card";
import { BillsCard } from "@/components/rent/bills-card";
import { RentLedger } from "@/components/rent/rent-ledger";
import { EndTenancyForm } from "./end-tenancy-form";
import { HouseRules } from "./house-rules";
import { RelistButton } from "./relist-button";

/**
 * One tenancy (H1), for the tenant and the landlord side: the unit and its
 * address, rent and terms, the other side's name and number, the house
 * rules and the request's thread. The landlord side ends it here, and
 * re-lists the unit afterwards. Since H2 the rent ledger and the receipts
 * follow "Rent and terms", since H3 the maintenance requests, since H4 the
 * bills and dues (under the ledger), since H5 the DMP form and the rental
 * agreement, and since H6 the building's notice board and emergency alert
 * (while active). Used by the tenancy page and by My home.
 */
export function TenancyView({
  info,
  payments,
  canRecord,
  extras,
  adHints,
  maintenance,
  papers,
  userId,
  canRaise,
  area,
  done,
  back,
  titleAs: Title = "h1",
}: {
  info: TenancyInfoRow;
  /** H2: the tenancy's receipts, newest first. */
  payments: RentPaymentRow[];
  /** H2: the landlord side records payments (not while suspended). */
  canRecord: boolean;
  /** H4: the tenancy's bills, rent changes and due day. */
  extras: TenancyRentExtras;
  /** H4: the landlord side, what the ad said about bills. */
  adHints?: AdBillingHints | null;
  /** H3: the tenancy's maintenance requests, newest first. */
  maintenance: MaintenanceRow[];
  /** H5: the DMP form and the agreement (null when they could not be loaded). */
  papers: TenancyPapersRow | null;
  /** H3: the signed-in member (the photo folder). */
  userId: string;
  /** H3: the tenant of an active tenancy reports problems (not while suspended). */
  canRaise: boolean;
  /** The building's area in the page's language. */
  area: string;
  /** ?done=ended after ending it here; since H4 also bills, billRemoved, rent and dueDay. */
  done?: string;
  back?: { href: string; label: string };
  titleAs?: "h1" | "h2";
}) {
  const t = useTranslations("Tenancy");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const asTenant = info.my_side === "tenant";
  const ended = info.status !== "active";
  const tenantName = info.tenant_name?.trim() || t("member");
  const landlordName = info.landlord_name?.trim() || t("member");
  const address = [
    t("unit", { label: info.unit_label }),
    info.floor_no !== null ? t("floor", { floor: formatNumber(info.floor_no, locale) }) : null,
    info.house_no,
    info.road_address,
    area,
  ]
    .filter(Boolean)
    .join(", ");
  const other = asTenant
    ? { title: t("yourLandlord"), name: landlordName, avatar: info.landlord_avatar, phone: info.landlord_phone }
    : { title: t("theTenant"), name: tenantName, avatar: info.tenant_avatar, phone: info.tenant_phone };

  return (
    <div className="flex flex-col gap-6" data-testid="tenancy-view">
      {back && (
        <Link href={back.href} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={ended ? "muted" : "success"}>{tEnum(`tenancyStatus.${info.status}`)}</Badge>
          <Badge variant="outline">{tEnum(`listingType.${info.listing_type}`)}</Badge>
        </div>
        <Title className="text-2xl font-bold break-words sm:text-3xl">
          {t("heading", { label: info.unit_label, building: info.building_name })}
        </Title>
        <p className="flex items-center gap-1 text-muted-foreground">
          <MapPin className="size-4 shrink-0" aria-hidden />
          {area}
          {info.landmark ? `, ${info.landmark}` : ""}
        </p>
      </div>

      {done === "ended" && <FormSuccessStatic title={t("doneEnded")} body={t("doneEndedBody")} />}

      {ended && info.ended_on && (
        <section
          aria-labelledby="tenancy-ended"
          className="flex flex-col gap-3 rounded-xl border border-accent/50 bg-accent/5 p-5"
          data-testid="tenancy-ended"
        >
          <h2 id="tenancy-ended" className="flex items-center gap-2 font-semibold">
            <CalendarX className="size-5 text-amber-700" aria-hidden />
            {t("endedTitle", { date: formatDate(info.ended_on, locale) })}
          </h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {info.end_reason && (
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t("endReason")}</dt>
                <dd className="font-medium">{tEnum(`tenancyEndReason.${info.end_reason}`)}</dd>
              </div>
            )}
            {info.end_note && (
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs text-muted-foreground">{t("endNote")}</dt>
                <dd className="break-words whitespace-pre-line">{info.end_note}</dd>
              </div>
            )}
          </dl>
          {info.ended_at && (
            <p className="text-xs text-muted-foreground">
              {t("endedBy", { name: info.ended_by_name?.trim() || t("member"), moment: formatDateTime(info.ended_at, locale) })}
            </p>
          )}
          {asTenant ? (
            <p className="text-sm">{t("endedTenantNote")}</p>
          ) : info.can_relist ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm">{info.unit_kind === "mess_room" && info.unit_status === "occupied" ? t("endedMessNote") : t("endedLandlordNote")}</p>
              <RelistButton listingId={info.listing_id} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("relistBlocked")}</p>
          )}
        </section>
      )}

      <section
        aria-labelledby="tenancy-terms"
        className="flex flex-col gap-4 rounded-xl border border-primary/40 bg-primary/5 p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 id="tenancy-terms" className="flex items-center gap-2 font-semibold">
            <BadgeCheck className="size-5 text-primary" aria-hidden />
            {t("terms")}
          </h2>
          <p className="text-xs text-muted-foreground">{t("confirmedOn", { date: formatDateTime(info.created_at, locale) })}</p>
        </div>
        <OfferTerms
          rent={info.monthly_rent}
          advance={info.advance_amount}
          startDate={info.start_date}
          members={info.members_count}
        />
        <p className="flex items-start gap-2 text-sm">
          <House className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 break-words">
            <span className="block text-xs text-muted-foreground">{t("address")}</span>
            {address}
          </span>
        </p>
      </section>

      <RentLedger info={info} payments={payments} canRecord={canRecord} extras={extras} />

      {/* A new ?done= after a change starts the card's forms afresh (no error left from before). */}
      <BillsCard
        key={done ?? "none"}
        info={info}
        extras={extras}
        payments={payments}
        canEdit={canRecord}
        done={done}
        adHints={adHints}
      />

      <MaintenanceSection info={info} rows={maintenance} userId={userId} canRaise={canRaise} />

      {papers && (
        <PapersCard
          tenancyId={info.id}
          papers={papers}
          asTenant={asTenant}
          ended={ended}
          tenantName={tenantName}
          landlordName={landlordName}
        />
      )}

      {!ended && (
        <TenancyBoardCard
          tenancyId={info.id}
          buildingId={info.building_id}
          buildingName={info.building_name}
          asTenant={asTenant}
          otherName={asTenant ? landlordName : tenantName}
          canPost={!asTenant && canRecord}
        />
      )}

      <section aria-labelledby="tenancy-other" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 id="tenancy-other" className="flex items-center gap-2 font-semibold">
          <UserRound className="size-5 text-muted-foreground" aria-hidden />
          {other.title}
        </h2>
        <div className="flex items-center gap-3">
          <Avatar className="size-12">
            {other.avatar && <AvatarImage src={other.avatar} alt="" />}
            <AvatarFallback>{nameInitials(other.name)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="font-medium break-words" data-testid="tenancy-other-name">
              {other.name}
            </span>
            {asTenant && <span className="text-sm text-muted-foreground">{tEnum(`postedAs.${info.posted_as}`)}</span>}
          </div>
        </div>
        {!asTenant && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{t("household")}</dt>
              <dd>
                {t("householdValue", {
                  household: tEnum(`householdType.${info.household_type}`),
                  count: info.members_count,
                })}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{t("occupation")}</dt>
              <dd className="break-words">{info.occupation}</dd>
            </div>
          </dl>
        )}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">{t("phone")}</span>
          {other.phone ? <PhoneLinks phone={other.phone} /> : <p className="text-sm text-muted-foreground">{t("noPhone")}</p>}
        </div>
      </section>

      <HouseRules rules={info.house_rules} extraRules={info.extra_rules} />

      <section aria-labelledby="tenancy-thread" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h2 id="tenancy-thread" className="flex items-center gap-2 font-semibold">
          <MessagesSquare className="size-5 text-muted-foreground" aria-hidden />
          {t("threadTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {asTenant ? t("threadBodyTenant") : t("threadBodyLandlord", { name: tenantName })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/dashboard/requests/${info.request_id}`}>{t("threadCta")}</Link>
          </Button>
          {/* A rented ad is readable only by its landlord side (RLS), so the tenant gets the link while it is live. */}
          {(!asTenant || info.listing_status === "active") && (
            <Button asChild variant="outline">
              <Link href={`/ads/${info.listing_id}`}>
                <ExternalLink aria-hidden />
                {t("adLink")}
              </Link>
            </Button>
          )}
        </div>
      </section>

      {info.can_end && (
        <EndTenancyForm
          tenancyId={info.id}
          tenantName={tenantName}
          unitLabel={info.unit_label}
          startDate={info.start_date}
          createdAt={info.created_at}
        />
      )}
    </div>
  );
}
