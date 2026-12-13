import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatNumber } from "@/lib/format";
import { formatBdPhoneLocal } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { NidShown } from "@/lib/data/papers";
import type { TenancyInfoRow, TenancyPapersRow } from "@/types/database";

/** The DMP form prints 3 rows for members at least, like the paper form. */
const MIN_MEMBER_ROWS = 3;

/** An NID number: in full when shown, otherwise only its last 4 digits (F8). */
export function nidText(nid: NidShown) {
  if (nid.full) return nid.full;
  return nid.last4 ? `•••••• ${nid.last4}` : null;
}

/**
 * H5: the Dhaka Metropolitan Police tenant registration form ("ভাড়াটিয়া
 * নিবন্ধন ফরম", dmp.gov.bd, important forms), filled in from the tenancy:
 * the same 17 items in the same order, with the photo box, the division,
 * thana and address at the top, and the date and signature lines at the
 * bottom. What nobody typed (post code, passport, the worker's and driver's
 * NID) prints as a blank line to fill in by hand. Fits one A4 page; the page
 * prints only this form.
 */
export function DmpFormView({
  info,
  papers,
  area,
  thana,
  division,
  nid,
  photoUrl,
  landlordName,
}: {
  info: TenancyInfoRow;
  papers: TenancyPapersRow;
  /** The area's name alone (এলাকা). */
  area: string;
  thana: string;
  /** The DMP division's name, or null for a blank line. */
  division: string | null;
  nid: NidShown;
  photoUrl: string | null;
  /** The present landlord (item 16): the first party of the agreement. */
  landlordName: string | null;
}) {
  const t = useTranslations("DmpForm");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const f = papers.dmp;
  const n = (i: number) => `${formatNumber(i, locale)}.`;
  const phone = (p: string | null | undefined) => (p ? formatBdPhoneLocal(p) : null);
  const floor =
    info.floor_no === null ? null : info.floor_no === 0 ? t("groundFloor") : t("floorValue", { floor: formatNumber(info.floor_no, locale) });
  const members = f?.members ?? [];
  const memberRows = Math.max(MIN_MEMBER_ROWS, members.length);
  const occupation = f
    ? f.workplace
      ? t("occupationValue", { occupation: f.occupation, workplace: f.workplace })
      : f.occupation
    : info.occupation;

  return (
    <article
      aria-labelledby="dmp-title"
      className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-xl border bg-white p-4 text-[13px] leading-snug text-slate-900 shadow-sm sm:p-8 print:max-w-none print:gap-3 print:rounded-none print:border-0 print:p-0 print:text-[11.5px] print:shadow-none"
      data-testid="dmp-form"
    >
      {/* Photo, title and the home's address, as at the top of the paper form. */}
      <header className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 sm:grid-cols-[7rem_minmax(0,1fr)_14rem] print:grid-cols-[28mm_minmax(0,1fr)_56mm]">
        <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg border border-slate-500 p-1 text-center text-[11px] leading-tight text-slate-600 print:rounded-md">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed link to a private photo (F8)
            <img src={photoUrl} alt={t("photoAlt", { name: info.tenant_name?.trim() || "" })} className="size-full object-cover" data-testid="dmp-photo" />
          ) : (
            <span>{t("photoBox")}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col items-center gap-1 text-center">
          <p className="text-lg font-bold sm:text-xl print:text-lg">{t("police")}</p>
          <div className="flex w-full max-w-60 flex-col gap-1 text-left">
            <Line label={t("division")} value={division} testId="dmp-division" />
            <Line label={t("thana")} value={thana} testId="dmp-thana" />
          </div>
          <h2 id="dmp-title" className="mt-1 border-b-2 border-slate-800 text-base font-bold sm:text-lg print:text-base">
            {t("formTitle")}
          </h2>
        </div>
        <div className="col-span-2 flex flex-col gap-1 rounded-lg border border-slate-500 p-2 sm:col-span-1 print:col-span-1 print:rounded-md">
          <Line label={t("flatFloor")} value={[info.unit_label, floor].filter(Boolean).join(" / ")} />
          <Line label={t("house")} value={info.house_no || info.building_name} />
          <Line label={t("road")} value={info.road_address} />
          <Line label={t("area")} value={area} />
          <Line label={t("postCode")} value={null} />
        </div>
      </header>

      <div className="flex flex-col gap-1.5">
        <Item n={n(1)}>
          <Line label={t("f1")} value={info.tenant_name?.trim() || null} testId="dmp-name" />
        </Item>
        <Item n={n(2)}>
          <Line label={t("f2")} value={f?.father_name} testId="dmp-father" />
        </Item>
        <Item n={n(3)}>
          <Pair>
            <Line label={t("f3")} value={f ? formatDate(f.birth_date, locale) : null} testId="dmp-birth" />
            <Line label={t("f3b")} value={f ? tEnum(`maritalStatus.${f.marital_status}`) : null} />
          </Pair>
        </Item>
        <Item n={n(4)}>
          <Line label={t("f4")} value={papers.tenant_permanent_address} testId="dmp-permanent" />
        </Item>
        <Item n={n(5)}>
          <Line label={t("f5")} value={occupation} testId="dmp-occupation" />
        </Item>
        <Item n={n(6)}>
          <Pair>
            <Line label={t("f6")} value={f?.religion ? tEnum(`religion.${f.religion}`) : null} />
            <Line label={t("f6b")} value={f?.education} />
          </Pair>
        </Item>
        <Item n={n(7)}>
          <Pair>
            <Line label={t("f7")} value={phone(papers.tenant_phone)} testId="dmp-mobile" />
            <Line label={t("f7b")} value={f?.email} />
          </Pair>
        </Item>
        <Item n={n(8)}>
          <Line label={t("f8")} value={nidText(nid)} testId="dmp-nid" mono />
        </Item>
        <Item n={n(9)}>
          <Line label={t("f9")} value={null} />
        </Item>
        <Item n={n(10)}>
          <span>{t("f10")}:</span>
          <Pair>
            <Line label={t("f10a")} value={f?.emergency_name} testId="dmp-emergency-name" />
            <Line label={t("f10b")} value={f?.emergency_relation} />
          </Pair>
          <Pair>
            <Line label={t("f10c")} value={f?.emergency_address} />
            <Line label={t("f10d")} value={phone(f?.emergency_phone)} />
          </Pair>
        </Item>
        <Item n={n(11)}>
          <span>{t("f11")}:</span>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] border-collapse text-left print:min-w-0" data-testid="dmp-members">
              <thead>
                <tr>
                  <th scope="col" className="w-12 border border-slate-500 px-1.5 py-0.5 font-medium">{t("colNo")}</th>
                  <th scope="col" className="border border-slate-500 px-1.5 py-0.5 font-medium">{t("colName")}</th>
                  <th scope="col" className="w-14 border border-slate-500 px-1.5 py-0.5 font-medium">{t("colAge")}</th>
                  <th scope="col" className="border border-slate-500 px-1.5 py-0.5 font-medium">{t("colOccupation")}</th>
                  <th scope="col" className="w-32 border border-slate-500 px-1.5 py-0.5 font-medium">{t("colMobile")}</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: memberRows }, (_, i) => {
                  const m = members[i];
                  return (
                    <tr key={i} className="h-6" data-testid={m ? "dmp-member-row" : undefined}>
                      <td className="border border-slate-500 px-1.5 py-0.5">{formatNumber(i + 1, locale)}</td>
                      <td className="border border-slate-500 px-1.5 py-0.5 break-words">{m?.name ?? ""}</td>
                      <td className="border border-slate-500 px-1.5 py-0.5">{m ? formatNumber(m.age, locale) : ""}</td>
                      <td className="border border-slate-500 px-1.5 py-0.5 break-words">{m?.occupation ?? ""}</td>
                      <td className="border border-slate-500 px-1.5 py-0.5 whitespace-nowrap">{phone(m?.phone) ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Item>
        <Item n={n(12)}>
          <Pair>
            <Line label={t("f12")} value={f?.worker_name} testId="dmp-worker" />
            <Line label={t("nidNo")} value={null} />
          </Pair>
          <Pair>
            <Line label={t("mobile")} value={phone(f?.worker_phone)} />
            <Line label={t("permanentAddress")} value={f?.worker_address} />
          </Pair>
        </Item>
        <Item n={n(13)}>
          <Pair>
            <Line label={t("f13")} value={f?.driver_name} testId="dmp-driver" />
            <Line label={t("nidNo")} value={null} />
          </Pair>
          <Pair>
            <Line label={t("mobile")} value={phone(f?.driver_phone)} />
            <Line label={t("permanentAddress")} value={f?.driver_address} />
          </Pair>
        </Item>
        <Item n={n(14)}>
          <Pair>
            <Line label={t("f14")} value={f?.prev_landlord_name} testId="dmp-prev-landlord" />
            <Line label={t("mobile")} value={phone(f?.prev_landlord_phone)} />
          </Pair>
          <Line label={t("address")} value={f?.prev_address} />
        </Item>
        <Item n={n(15)}>
          <Line label={t("f15")} value={f?.leave_reason} />
        </Item>
        <Item n={n(16)}>
          <Pair>
            <Line label={t("f16")} value={landlordName} testId="dmp-landlord" />
            <Line label={t("mobile")} value={phone(papers.ad_phone)} />
          </Pair>
        </Item>
        <Item n={n(17)}>
          <Line label={t("f17")} value={formatDate(info.start_date, locale)} testId="dmp-since" />
        </Item>
      </div>

      <footer className="mt-6 flex flex-col gap-4 print:mt-8">
        <div className="flex items-end justify-between gap-6">
          <span className="w-36 border-t border-dotted border-slate-500 pt-1 text-center">{t("date")}</span>
          <span className="w-44 border-t border-dotted border-slate-500 pt-1 text-center">{t("signature")}</span>
        </div>
        <p className="font-semibold">{t("note")}</p>
      </footer>
    </article>
  );
}

function Item({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div className="flex gap-1.5 break-inside-avoid">
      <span className="w-7 shrink-0 text-right tabular-nums">{n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>
    </div>
  );
}

/** Two lines side by side on wider screens and on paper. */
function Pair({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 print:grid-cols-2">{children}</div>;
}

/** A label and its value on a dotted line; an empty value leaves the line for writing by hand. */
function Line({
  label,
  value,
  testId,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  testId?: string;
  mono?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-end gap-1.5">
      {/* A long label wraps (at most 60% of the line), so the value always keeps room. */}
      <span className="max-w-[60%] shrink-0">{label}:</span>
      <span
        className={cn(
          "min-h-[1.45em] min-w-0 flex-1 border-b border-dotted border-slate-500 px-1 break-words",
          mono && "tracking-wide tabular-nums",
        )}
        data-testid={testId}
      >
        {value ?? ""}
      </span>
    </div>
  );
}
