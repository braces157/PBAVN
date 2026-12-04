const ISO2_BY_CODE: Record<string, string> = {
  KOR: "kr",
  ESP: "es",
  VIE: "vn", VNM: "vn",
  TUR: "tr",
  BEL: "be",
  GRE: "gr", GRC: "gr",
  COL: "co",
  NED: "nl", NLD: "nl",
  JPN: "jp",
  AUT: "at",
  FRA: "fr",
  GER: "de", DEU: "de",
  USA: "us",
  DEN: "dk", DNK: "dk",
  EGY: "eg",
  ITA: "it",
  POR: "pt", PRT: "pt",
  SWE: "se",
  MEX: "mx",
  CHN: "cn",
  ECU: "ec",
  PER: "pe",
  CAM: "kh", KHM: "kh",
  GBR: "gb", UK: "gb",
  TPE: "tw", TWN: "tw",
  BRA: "br",
  ARG: "ar",
  SUI: "ch", CHE: "ch",
  POL: "pl",
  CZE: "cz",
  ROU: "ro",
  HUN: "hu",
  THA: "th",
  MAS: "my", MYS: "my",
  PHI: "ph", PHL: "ph",
  AUS: "au",
  CAN: "ca",
};

/** Canonical 3-letter sports code (IOC/PBA style) keyed by ISO-2 code. */
const CANONICAL_BY_ISO2: Record<string, string> = {
  kr: "KOR",
  es: "ESP",
  vn: "VIE",
  tr: "TUR",
  be: "BEL",
  gr: "GRE",
  co: "COL",
  nl: "NED",
  jp: "JPN",
  at: "AUT",
  fr: "FRA",
  de: "GER",
  us: "USA",
  dk: "DEN",
  eg: "EGY",
  it: "ITA",
  pt: "POR",
  se: "SWE",
  mx: "MEX",
  cn: "CHN",
  ec: "ECU",
  pe: "PER",
  kh: "CAM",
  gb: "GBR",
  tw: "TPE",
  br: "BRA",
  ar: "ARG",
  ch: "SUI",
  pl: "POL",
  cz: "CZE",
  ro: "ROU",
  hu: "HUN",
  th: "THA",
  my: "MAS",
  ph: "PHI",
  au: "AUS",
  ca: "CAN",
};

/**
 * Canonicalize mixed ISO-2 (`KR`, `VN`) and ISO-3/IOC (`KOR`, `VNM`, `VIE`)
 * upstream country codes into one consistent 3-letter sports code so filter
 * chips and badges never duplicate the same country.
 */
export function normalizeNationCode(nation: string | null | undefined): string | null {
  const key = (nation ?? "").trim().toUpperCase();
  if (!key || key === "—" || key === "-") return null;
  const iso2 = ISO2_BY_CODE[key] ?? (/^[A-Z]{2}$/.test(key) ? key.toLowerCase() : null);
  if (iso2 && CANONICAL_BY_ISO2[iso2]) return CANONICAL_BY_ISO2[iso2];
  return key;
}

export function flagClass(nation: string | null | undefined): string {
  const key = (nation ?? "").trim().toUpperCase();
  if (!key || key === "—") return "f";
  const iso2 = ISO2_BY_CODE[key] ?? (/^[A-Z]{2}$/.test(key) ? key.toLowerCase() : null);
  return iso2 ? `f fi fi-${iso2}` : "f";
}
