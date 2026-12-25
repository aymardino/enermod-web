/** Land borders between the countries of the inventory (ISO2), islands left out. Each one is also a
 *  common line on the country maps (public/geo/countries). */
export const LAND_BORDERS: Record<string, string[]> = Object.fromEntries(
  Object.entries({
    DZ: "MA MR ML NE LY TN", AO: "CG CD ZM NA", BJ: "TG BF NE NG", BW: "NA ZM ZW ZA", BF: "ML NE BJ TG GH CI", BI: "RW TZ CD",
    CM: "NG TD CF CG GA GQ", CF: "TD SD SS CD CG CM", TD: "LY SD CF CM NG NE", CD: "CF SS UG RW BI TZ ZM AO CG", CG: "GA CM CF CD AO",
    DJ: "ER ET SO", EG: "LY SD", GQ: "CM GA", ER: "SD ET DJ", SZ: "ZA MZ", ET: "ER DJ SO KE SS SD", GA: "GQ CM CG", GM: "SN",
    GH: "CI BF TG", GN: "GW SN ML CI LR SL", GW: "SN GN", CI: "LR GN ML BF GH", KE: "ET SO TZ UG SS", LS: "ZA", LR: "SL GN CI",
    LY: "TN DZ NE TD SD EG", MW: "TZ MZ ZM", ML: "DZ NE BF CI GN SN MR", MR: "DZ ML SN", MA: "DZ", MZ: "TZ MW ZM ZW ZA SZ",
    NA: "AO ZM BW ZA", NE: "DZ LY TD NG BJ BF ML", NG: "BJ NE TD CM", RW: "UG TZ BI CD", SN: "MR ML GN GW GM", SL: "GN LR",
    SO: "ET DJ KE", ZA: "NA BW ZW MZ SZ LS", SS: "SD ET KE UG CD CF", SD: "EG LY TD CF SS ET ER", TZ: "KE UG RW BI CD ZM MW MZ",
    TG: "GH BF BJ", TN: "DZ LY", UG: "SS KE TZ RW CD", ZM: "CD TZ MW MZ ZW BW NA AO", ZW: "ZM MZ ZA BW",
  }).map(([iso2, list]) => [iso2, list.split(" ")]),
);
