// H2: an amount of taka in words for a receipt, the way receipt books and
// cheques in Bangladesh write it (crore, lakh, thousand, hundred):
//   bn: "ষোলো হাজার পাঁচশত টাকা মাত্র"
//   en: "Taka sixteen thousand five hundred only"
// Whole taka only; receipts never have paisa.

const BN_0_99 = [
  "শূন্য", "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়",
  "দশ", "এগারো", "বারো", "তেরো", "চৌদ্দ", "পনেরো", "ষোলো", "সতেরো", "আঠারো", "উনিশ",
  "বিশ", "একুশ", "বাইশ", "তেইশ", "চব্বিশ", "পঁচিশ", "ছাব্বিশ", "সাতাশ", "আটাশ", "উনত্রিশ",
  "ত্রিশ", "একত্রিশ", "বত্রিশ", "তেত্রিশ", "চৌত্রিশ", "পঁয়ত্রিশ", "ছত্রিশ", "সাঁইত্রিশ", "আটত্রিশ", "উনচল্লিশ",
  "চল্লিশ", "একচল্লিশ", "বিয়াল্লিশ", "তেতাল্লিশ", "চুয়াল্লিশ", "পঁয়তাল্লিশ", "ছেচল্লিশ", "সাতচল্লিশ", "আটচল্লিশ", "উনপঞ্চাশ",
  "পঞ্চাশ", "একান্ন", "বাহান্ন", "তিপ্পান্ন", "চুয়ান্ন", "পঞ্চান্ন", "ছাপ্পান্ন", "সাতান্ন", "আটান্ন", "উনষাট",
  "ষাট", "একষট্টি", "বাষট্টি", "তেষট্টি", "চৌষট্টি", "পঁয়ষট্টি", "ছেষট্টি", "সাতষট্টি", "আটষট্টি", "উনসত্তর",
  "সত্তর", "একাত্তর", "বাহাত্তর", "তিয়াত্তর", "চুয়াত্তর", "পঁচাত্তর", "ছিয়াত্তর", "সাতাত্তর", "আটাত্তর", "উনআশি",
  "আশি", "একাশি", "বিরাশি", "তিরাশি", "চুরাশি", "পঁচাশি", "ছিয়াশি", "সাতাশি", "আটাশি", "উননব্বই",
  "নব্বই", "একানব্বই", "বিরানব্বই", "তিরানব্বই", "চুরানব্বই", "পঁচানব্বই", "ছিয়ানব্বই", "সাতানব্বই", "আটানব্বই", "নিরানব্বই",
];

const EN_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

type Scale = { below100: (n: number) => string; hundred: string; thousand: string; lakh: string; crore: string };

const BN: Scale = {
  below100: (n) => BN_0_99[n],
  hundred: "শত",
  thousand: "হাজার",
  lakh: "লক্ষ",
  crore: "কোটি",
};

const EN: Scale = {
  below100: (n) => (n < 20 ? EN_ONES[n] : EN_TENS[Math.floor(n / 10)] + (n % 10 ? `-${EN_ONES[n % 10]}` : "")),
  hundred: "hundred",
  thousand: "thousand",
  lakh: "lakh",
  crore: "crore",
};

function spell(n: number, s: Scale, bn: boolean): string {
  if (n === 0) return s.below100(0);
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const hundred = Math.floor((n % 1_000) / 100);
  const rest = n % 100;
  // Crores above 99 are spelt out the same way ("one hundred crore").
  if (crore) parts.push(`${spell(crore, s, bn)} ${s.crore}`);
  if (lakh) parts.push(`${s.below100(lakh)} ${s.lakh}`);
  if (thousand) parts.push(`${s.below100(thousand)} ${s.thousand}`);
  // "পাঁচশত" is one word in Bangla; "five hundred" is two in English.
  if (hundred) parts.push(bn ? `${s.below100(hundred)}${s.hundred}` : `${s.below100(hundred)} ${s.hundred}`);
  if (rest) parts.push(s.below100(rest));
  return parts.join(" ");
}

/** The amount in words, ready for the receipt's "in words" line. */
export function amountInWords(amount: number, locale: string) {
  const n = Math.max(0, Math.floor(amount));
  return locale === "bn" ? `${spell(n, BN, true)} টাকা মাত্র` : `Taka ${spell(n, EN, false)} only`;
}
