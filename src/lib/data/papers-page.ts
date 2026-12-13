import "server-only";
import { cache } from "react";
import { getLocationTree } from "@/lib/data/locations";
import { getTenancyPapers } from "@/lib/data/papers";
import { getTenancyInfo } from "@/lib/data/tenancies";
import { placeName } from "@/lib/format";
import { dmpDivision } from "@/lib/papers";

/**
 * H5: what every papers page loads: the tenancy (H1), both papers and the
 * home's area, thana and DMP division in the page's language. Null for
 * anybody but the tenancy's two sides.
 */
export const loadPapersPage = cache(async (tenancyId: string, locale: string) => {
  const [info, papers, tree] = await Promise.all([getTenancyInfo(tenancyId), getTenancyPapers(tenancyId), getLocationTree()]);
  if (!info || !papers) return null;
  const area = tree.areas.find((a) => a.id === info.area_id) ?? null;
  const thana = area ? (tree.thanas.find((t) => t.id === area.thana_id) ?? null) : null;
  return {
    info,
    papers,
    area: placeName(area, locale),
    thana: placeName(thana, locale),
    division: dmpDivision(thana?.id),
  };
});
