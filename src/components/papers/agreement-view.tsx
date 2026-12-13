import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { amountInWords } from "@/lib/amount-words";
import { formatDate, formatNumber, formatTaka } from "@/lib/format";
import { agreementEndDate } from "@/lib/papers";
import { formatBdPhoneLocal } from "@/lib/phone";
import type { NidShown } from "@/lib/data/papers";
import type { AgreementRow, TenancyInfoRow, TenancyPapersRow, UtilityPayerOrNone } from "@/types/database";
import { nidText } from "./dmp-form-view";

/** A blank to fill in by hand, where the template leaves one. */
const BLANK = "____________";

/**
 * H5: the rental agreement, from bari-bhara-agreement-template.md (part 1,
 * clauses 1 to 17), filled in from the tenancy (parties, home, rent,
 * advance, start date, due day) and the terms the landlord side typed
 * (term, notice periods, utilities, furniture, other terms as clause 18).
 * The signing date, the witnesses and anything nobody typed stay as blanks
 * for the day it is signed. In the page's language; prints on its own
 * across a few A4 pages, a clause never split between two.
 */
export function AgreementView({
  info,
  papers,
  agreement,
  area,
  thana,
  firstParty,
  nids,
}: {
  info: TenancyInfoRow;
  papers: TenancyPapersRow;
  agreement: AgreementRow;
  area: string;
  thana: string;
  /** The first party's name (the owner on a caretaker's ad). */
  firstParty: string | null;
  nids: { tenant: NidShown; firstParty: NidShown };
}) {
  const t = useTranslations("Agreement");
  const tEnum = useTranslations("Enums");
  const locale = useLocale();
  const f = papers.dmp;
  const num = (n: number) => formatNumber(n, locale);
  const or = (v: string | null | undefined) => (v && v.trim() ? v : BLANK);
  const phone = (p: string | null | undefined) => (p ? formatBdPhoneLocal(p) : null);
  const days = (n: number | null) => (n === null ? BLANK : num(n));
  const payer = (p: UtilityPayerOrNone) => tEnum(`utilityPayer.${p}`);
  const floor = info.floor_no === null ? BLANK : info.floor_no === 0 ? t("groundFloor") : num(info.floor_no);
  const due =
    papers.due_day === null
      ? t("dueDefault")
      : papers.due_next_month
        ? t("dueNext", { day: num(papers.due_day) })
        : t("dueSame", { day: num(papers.due_day) });
  const advanceOverLimit = info.advance_amount > info.monthly_rent;
  const tenantOccupation = f
    ? f.workplace
      ? t("occupationValue", { occupation: f.occupation, workplace: f.workplace })
      : f.occupation
    : info.occupation;
  const clauses: { title: string; body: ReactNode }[] = [
    {
      title: t("c1"),
      body: (
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <Party
            title={t("firstParty")}
            testId="agreement-first-party"
            rows={[
              [t("name"), or(firstParty)],
              [t("fatherName"), or(papers.first_party_father_name)],
              [t("nid"), or(nidText(nids.firstParty))],
              [t("address"), or(papers.first_party_address)],
              // A caretaker's number is not the owner's: left for the owner to write.
              [t("mobile"), or(papers.first_party_is_poster ? phone(papers.ad_phone) : null)],
            ]}
          />
          <Party
            title={t("secondParty")}
            testId="agreement-second-party"
            rows={[
              [t("name"), or(info.tenant_name)],
              [t("fatherName"), or(f?.father_name)],
              [t("nid"), or(nidText(nids.tenant))],
              [t("occupation"), or(tenantOccupation)],
              [t("permanentAddress"), or(papers.tenant_permanent_address)],
              [t("previousAddress"), or(f?.prev_address)],
              [t("familyCount"), t("familyCountValue", { count: num(info.members_count) })],
              [t("mobile"), or(phone(papers.tenant_phone))],
            ]}
          />
        </div>
      ),
    },
    {
      title: t("c2"),
      body: (
        <>
          <p data-testid="agreement-property">
            {t("c2Building", {
              building: [info.building_name, info.house_no].filter(Boolean).join(", "),
              road: or(info.road_address),
              area: or(area),
              thana: or(thana),
            })}
          </p>
          <p>
            {t("c2Unit", {
              unit: info.unit_label,
              floor,
              size: papers.unit_size_sqft ? num(papers.unit_size_sqft) : BLANK,
              bedrooms: papers.unit_bedrooms !== null ? num(papers.unit_bedrooms) : BLANK,
            })}
          </p>
          <p className="break-words whitespace-pre-line">{t("c2Furnishings", { list: or(agreement.furnishings) })}</p>
        </>
      ),
    },
    {
      title: t("c3"),
      body: (
        <p data-testid="agreement-term">
          {t("c3Body", {
            from: formatDate(info.start_date, locale),
            to: formatDate(agreementEndDate(info.start_date, agreement.term_months), locale),
            months: num(agreement.term_months),
          })}
        </p>
      ),
    },
    {
      title: t("c4"),
      body: (
        <p data-testid="agreement-rent">
          {t("c4Body", {
            rent: formatTaka(info.monthly_rent, locale),
            words: amountInWords(info.monthly_rent, locale),
            due,
          })}
        </p>
      ),
    },
    {
      title: t("c5"),
      body: (
        <p data-testid="agreement-advance">
          {info.advance_amount > 0
            ? t("c5Paid", { advance: formatTaka(info.advance_amount, locale) })
            : t("c5None")}{" "}
          {/* The Act's one-month limit is stated only when the advance keeps to it. */}
          {info.advance_amount > 0 && !advanceOverLimit && `${t("c5Limit")} `}
          {t("c5NoSalami")}
          {info.advance_amount > 0 && ` ${t("c5Return", { days: days(agreement.advance_return_days) })}`}
        </p>
      ),
    },
    { title: t("c6"), body: <p>{t("c6Body")}</p> },
    { title: t("c7"), body: <p>{t("c7Body", { days: days(agreement.rent_notice_days) })}</p> },
    {
      title: t("c8"),
      body: (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-left print:min-w-0" data-testid="agreement-utilities">
            <thead>
              <tr>
                <th scope="col" className="border border-slate-400 px-2 py-1 font-medium">{t("colCost")}</th>
                <th scope="col" className="border border-slate-400 px-2 py-1 font-medium">{t("colPaidBy")}</th>
                <th scope="col" className="border border-slate-400 px-2 py-1 font-medium">{t("colNote")}</th>
              </tr>
            </thead>
            <tbody>
              <UtilityRow
                cost={t("costElectricity")}
                by={payer(agreement.electricity_by)}
                note={t("meterNo", { meter: or(agreement.electricity_meter) })}
              />
              <UtilityRow cost={t("costGas")} by={payer(agreement.gas_by)} />
              <UtilityRow cost={t("costWater")} by={payer(agreement.water_by)} />
              <UtilityRow
                cost={t("costService")}
                by={payer(agreement.service_by)}
                note={
                  agreement.service_by === "none"
                    ? undefined
                    : t("serviceMonthly", {
                        amount: agreement.service_amount ? formatTaka(agreement.service_amount, locale) : BLANK,
                      })
                }
              />
              <UtilityRow cost={t("costHoldingTax")} by={payer("landlord")} />
            </tbody>
          </table>
        </div>
      ),
    },
    { title: t("c9"), body: <p>{t("c9Body")}</p> },
    { title: t("c10"), body: <p>{t("c10Body")}</p> },
    { title: t("c11"), body: <p>{t("c11Body")}</p> },
    { title: t("c12"), body: <p>{t("c12Body")}</p> },
    { title: t("c13"), body: <p>{t("c13Body")}</p> },
    { title: t("c14"), body: <p>{t("c14Body", { days: days(agreement.end_notice_days) })}</p> },
    { title: t("c15"), body: <p>{t("c15Body")}</p> },
    { title: t("c16"), body: <p>{t("c16Body")}</p> },
    { title: t("c17"), body: <p>{t("c17Body")}</p> },
    ...(agreement.extra_terms
      ? [
          {
            title: t("c18"),
            body: (
              <p className="break-words whitespace-pre-line" data-testid="agreement-extra">
                {agreement.extra_terms}
              </p>
            ),
          },
        ]
      : []),
  ];

  return (
    <article
      aria-labelledby="agreement-title"
      className="mx-auto flex w-full max-w-3xl flex-col gap-5 rounded-xl border bg-white p-5 text-sm leading-relaxed text-slate-900 shadow-sm sm:p-8 print:max-w-none print:gap-3 print:rounded-none print:border-0 print:p-0 print:text-[12px] print:shadow-none"
      data-testid="agreement"
    >
      <header className="flex flex-col items-center gap-2 text-center">
        <h2 id="agreement-title" className="text-xl font-bold sm:text-2xl print:text-xl">
          {t("title")}
        </h2>
        <p className="max-w-xl">{t("intro", { blank: BLANK })}</p>
      </header>

      <ol className="flex flex-col gap-4 print:gap-3">
        {clauses.map((c, i) => (
          <li key={i} className="flex flex-col gap-1.5 break-inside-avoid">
            <h3 className="font-semibold">{t("clauseHeading", { n: num(i + 1), title: c.title })}</h3>
            {c.body}
          </li>
        ))}
      </ol>

      <section aria-labelledby="agreement-signatures" className="flex flex-col gap-2 break-inside-avoid">
        <h3 id="agreement-signatures" className="font-semibold">
          {t("signatures")}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-left print:min-w-0" data-testid="agreement-signatures">
            <thead>
              <tr>
                <th scope="col" className="w-28 border border-slate-400 px-2 py-1">
                  <span className="sr-only">{t("colParty")}</span>
                </th>
                <th scope="col" className="border border-slate-400 px-2 py-1 font-medium">{t("name")}</th>
                <th scope="col" className="w-40 border border-slate-400 px-2 py-1 font-medium">{t("colSignature")}</th>
                <th scope="col" className="w-28 border border-slate-400 px-2 py-1 font-medium">{t("colDate")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                [t("landlord"), firstParty ?? ""],
                [t("tenant"), info.tenant_name?.trim() ?? ""],
                [t("witness", { n: num(1) }), ""],
                [t("witness", { n: num(2) }), ""],
              ].map(([who, name]) => (
                <tr key={who} className="h-12">
                  <th scope="row" className="border border-slate-400 px-2 py-1 text-left font-medium">
                    {who}
                  </th>
                  <td className="border border-slate-400 px-2 py-1 break-words">{name}</td>
                  <td className="border border-slate-400 px-2 py-1" />
                  <td className="border border-slate-400 px-2 py-1" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}

function Party({ title, rows, testId }: { title: string; rows: [string, string][]; testId: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-testid={testId}>
      <p className="font-semibold">{title}</p>
      <dl className="flex flex-col gap-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-w-0 gap-1.5">
            <dt className="max-w-[60%] shrink-0">{label}:</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function UtilityRow({ cost, by, note }: { cost: string; by: string; note?: string }) {
  return (
    <tr>
      <td className="border border-slate-400 px-2 py-1">{cost}</td>
      <td className="border border-slate-400 px-2 py-1">{by}</td>
      <td className="border border-slate-400 px-2 py-1">{note ?? ""}</td>
    </tr>
  );
}
