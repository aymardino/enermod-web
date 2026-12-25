/** The 54 countries of the inventory: ISO2 (as stored on studies) → ISO3, power pool, EN and FR
 *  names. Static reference data, so that a page can name a country without a request and without
 *  locale-dependent Intl output that could differ between server and client. */
export const AFRICA_COUNTRIES: Record<string, { iso3: string; pool: string; en: string; fr: string }> = {
  DZ: { iso3: "DZA", pool: "COMELEC", en: "Algeria", fr: "Algérie" },
  AO: { iso3: "AGO", pool: "SAPP", en: "Angola", fr: "Angola" },
  BJ: { iso3: "BEN", pool: "WAPP", en: "Benin", fr: "Bénin" },
  BW: { iso3: "BWA", pool: "SAPP", en: "Botswana", fr: "Botswana" },
  BF: { iso3: "BFA", pool: "WAPP", en: "Burkina Faso", fr: "Burkina Faso" },
  BI: { iso3: "BDI", pool: "EAPP", en: "Burundi", fr: "Burundi" },
  CM: { iso3: "CMR", pool: "CAPP", en: "Cameroon", fr: "Cameroun" },
  CV: { iso3: "CPV", pool: "WAPP", en: "Cape Verde", fr: "Cap-Vert" },
  CF: { iso3: "CAF", pool: "CAPP", en: "Central African Republic", fr: "République centrafricaine" },
  TD: { iso3: "TCD", pool: "CAPP", en: "Chad", fr: "Tchad" },
  KM: { iso3: "COM", pool: "EAPP", en: "Comoros", fr: "Comores" },
  CD: { iso3: "COD", pool: "SAPP", en: "Democratic Republic of the Congo", fr: "République démocratique du Congo" },
  DJ: { iso3: "DJI", pool: "EAPP", en: "Djibouti", fr: "Djibouti" },
  EG: { iso3: "EGY", pool: "EAPP", en: "Egypt", fr: "Égypte" },
  GQ: { iso3: "GNQ", pool: "CAPP", en: "Equatorial Guinea", fr: "Guinée équatoriale" },
  ER: { iso3: "ERI", pool: "EAPP", en: "Eritrea", fr: "Érythrée" },
  SZ: { iso3: "SWZ", pool: "SAPP", en: "Eswatini", fr: "Eswatini" },
  ET: { iso3: "ETH", pool: "EAPP", en: "Ethiopia", fr: "Éthiopie" },
  GA: { iso3: "GAB", pool: "CAPP", en: "Gabon", fr: "Gabon" },
  GM: { iso3: "GMB", pool: "WAPP", en: "Gambia", fr: "Gambie" },
  GH: { iso3: "GHA", pool: "WAPP", en: "Ghana", fr: "Ghana" },
  GN: { iso3: "GIN", pool: "WAPP", en: "Guinea", fr: "Guinée" },
  GW: { iso3: "GNB", pool: "WAPP", en: "Guinea-Bissau", fr: "Guinée-Bissau" },
  CI: { iso3: "CIV", pool: "WAPP", en: "Ivory Coast", fr: "Côte d’Ivoire" },
  KE: { iso3: "KEN", pool: "EAPP", en: "Kenya", fr: "Kenya" },
  LS: { iso3: "LSO", pool: "SAPP", en: "Lesotho", fr: "Lesotho" },
  LR: { iso3: "LBR", pool: "WAPP", en: "Liberia", fr: "Liberia" },
  LY: { iso3: "LBY", pool: "COMELEC", en: "Libya", fr: "Libye" },
  MG: { iso3: "MDG", pool: "EAPP", en: "Madagascar", fr: "Madagascar" },
  MW: { iso3: "MWI", pool: "SAPP", en: "Malawi", fr: "Malawi" },
  ML: { iso3: "MLI", pool: "WAPP", en: "Mali", fr: "Mali" },
  MR: { iso3: "MRT", pool: "COMELEC", en: "Mauritania", fr: "Mauritanie" },
  MU: { iso3: "MUS", pool: "EAPP", en: "Mauritius", fr: "Maurice" },
  MA: { iso3: "MAR", pool: "COMELEC", en: "Morocco", fr: "Maroc" },
  MZ: { iso3: "MOZ", pool: "SAPP", en: "Mozambique", fr: "Mozambique" },
  NA: { iso3: "NAM", pool: "SAPP", en: "Namibia", fr: "Namibie" },
  NE: { iso3: "NER", pool: "WAPP", en: "Niger", fr: "Niger" },
  NG: { iso3: "NGA", pool: "WAPP", en: "Nigeria", fr: "Nigeria" },
  CG: { iso3: "COG", pool: "CAPP", en: "Republic of the Congo", fr: "République du Congo" },
  RW: { iso3: "RWA", pool: "EAPP", en: "Rwanda", fr: "Rwanda" },
  ST: { iso3: "STP", pool: "CAPP", en: "Sao Tome and Principe", fr: "Sao Tomé-et-Principe" },
  SN: { iso3: "SEN", pool: "WAPP", en: "Senegal", fr: "Sénégal" },
  SC: { iso3: "SYC", pool: "EAPP", en: "Seychelles", fr: "Seychelles" },
  SL: { iso3: "SLE", pool: "WAPP", en: "Sierra Leone", fr: "Sierra Leone" },
  SO: { iso3: "SOM", pool: "EAPP", en: "Somalia", fr: "Somalie" },
  ZA: { iso3: "ZAF", pool: "SAPP", en: "South Africa", fr: "Afrique du Sud" },
  SS: { iso3: "SSD", pool: "EAPP", en: "South Sudan", fr: "Soudan du Sud" },
  SD: { iso3: "SDN", pool: "EAPP", en: "Sudan", fr: "Soudan" },
  TZ: { iso3: "TZA", pool: "EAPP", en: "Tanzania", fr: "Tanzanie" },
  TG: { iso3: "TGO", pool: "WAPP", en: "Togo", fr: "Togo" },
  TN: { iso3: "TUN", pool: "COMELEC", en: "Tunisia", fr: "Tunisie" },
  UG: { iso3: "UGA", pool: "EAPP", en: "Uganda", fr: "Ouganda" },
  ZM: { iso3: "ZMB", pool: "SAPP", en: "Zambia", fr: "Zambie" },
  ZW: { iso3: "ZWE", pool: "SAPP", en: "Zimbabwe", fr: "Zimbabwe" },
};

/** ISO3, pool and the localised name of a country code as stored on studies (ISO2). Unknown codes
 *  fall back to the code itself. */
export function countryInfo(code: string, locale: string): { iso2: string; iso3: string; pool: string; name: string } {
  const c = AFRICA_COUNTRIES[code.toUpperCase()];
  if (!c) return { iso2: code, iso3: code, pool: "", name: code };
  return { iso2: code.toUpperCase(), iso3: c.iso3, pool: c.pool, name: locale === "fr" ? c.fr : c.en };
}
