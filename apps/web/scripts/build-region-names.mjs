/* Country names in English and French for every ISO 3166-1 code, written to src/data/region-names.json.
 * The names come from the CLDR data of the Node that runs this script. They are kept in a file, not read
 * from Intl.DisplayNames at run time, because servers and browsers carry different versions of them: the
 * page sent by the server would then differ from the one the browser draws.
 *
 *   node scripts/build-region-names.mjs
 */
import { writeFileSync } from "node:fs";

const en = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
const fr = new Intl.DisplayNames(["fr"], { type: "region", fallback: "none" });
// codes that are not countries, or are retired, although CLDR names them
const NOT_COUNTRIES = new Set(["AC", "AN", "BU", "CP", "CQ", "CS", "DD", "DG", "DY", "EA", "EU", "EZ", "FX", "HV", "IC", "NH", "NT", "QO", "RH", "SU", "TA", "TP", "UK", "UN", "VD", "XA", "XB", "XK", "YD", "YU", "ZR", "ZZ"]);

const names = {};
for (let a = 65; a <= 90; a++) {
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (!NOT_COUNTRIES.has(code) && en.of(code)) names[code] = [en.of(code), fr.of(code)];
  }
}
names.XK = ["Kosovo", "Kosovo"];

const lines = Object.entries(names).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(new URL("../src/data/region-names.json", import.meta.url), `{\n${lines.join(",\n")}\n}\n`);
console.log(`${lines.length} names`);
