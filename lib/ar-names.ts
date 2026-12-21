/**
 * Latin → Arabic names, used for Arabic convocation letters.
 * Best path is the server route (/api/translate-names, an AI translation);
 * this local version is the always-available fallback: a small dictionary of
 * common Tunisian names and clubs plus a rule-based transliteration. Its
 * output is a suggestion the person can edit before the letter is generated.
 */
const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim()

const WORDS: Record<string, string> = {
  ben: "بن", bel: "بل", bin: "بن", el: "ال", al: "ال", abd: "عبد", abdel: "عبد", abdelli: "عبد العلي",
  sarra: "سارة", sara: "سارة", yasmine: "ياسمين", yasmin: "ياسمين", amira: "أميرة", ines: "إيناس", inès: "إيناس", rania: "رانيا", nour: "نور", noor: "نور",
  mariem: "مريم", maryem: "مريم", meriem: "مريم", mariam: "مريم", marwa: "مروى", fatma: "فاطمة", fatima: "فاطمة", aya: "آية", eya: "آية", rahma: "رحمة",
  syrine: "سيرين", cyrine: "سيرين", sirine: "سيرين", chaima: "شيماء", chaimae: "شيماء", hela: "هالة", emna: "آمنة", amina: "أمينة", amel: "أمل", imen: "إيمان", iman: "إيمان",
  ichraf: "إشراف", rim: "ريم", salma: "سلمى", samar: "سمر", olfa: "ألفة", ghofrane: "غفران", wided: "وداد", wafa: "وفاء", khouloud: "خلود", mouna: "منى", lina: "لينا",
  maram: "مرام", mayssa: "ميساء", hiba: "هبة", nesrine: "نسرين", rihab: "رحاب", houda: "هدى", dorra: "درة", oumaima: "أميمة", asma: "أسماء", hajer: "هاجر", najla: "نجلاء",
  nadia: "نادية", soumaya: "سمية", sondes: "سندس", chadha: "شذى", chahd: "شهد", jihen: "جيهان", farah: "فرح", ranim: "رنيم", yosra: "يسرى", ghada: "غادة", hanen: "حنان", hanene: "حنان",
  trabelsi: "الطرابلسي", gharbi: "الغربي", jebali: "الجبالي", mejri: "المجري", hammami: "الحمامي", bouazizi: "بوعزيزي", khlifi: "الخليفي", saidi: "السعيدي", mansouri: "المنصوري",
  chebbi: "الشابي", ayari: "العياري", jlassi: "الجلاصي", dridi: "الدريدي", ferchichi: "الفرشيشي", hamdi: "حمدي", sassi: "الساسي", ouertani: "الورتاني", salem: "سالم", ali: "علي",
  mohamed: "محمد", ahmed: "أحمد", slimani: "سليماني", belhaj: "بلحاج", haj: "حاج", chérif: "الشريف", cherif: "الشريف",
}

// Clubs marked (v) were checked against Arabic Wikipedia pages; the others are the usual Tunisian spelling.
const CLUBS: Record<string, string> = {
  "bh": "الجمعية الرياضية لبنك الإسكان", /* (v) AS Banque de l'Habitat */
  "as bh": "الجمعية الرياضية لبنك الإسكان", "bh bank": "الجمعية الرياضية لبنك الإسكان", "as banque de l habitat": "الجمعية الرياضية لبنك الإسكان",
  "asf sousse": "الجمعية الرياضية النسائية بسوسة", /* (v) */ "as feminine de sousse": "الجمعية الرياضية النسائية بسوسة",
  "bou haj la": "الجمعية الرياضية النسائية ببوحجلة", "bouhajla": "الجمعية الرياضية النسائية ببوحجلة", "asf bouhajla": "الجمعية الرياضية النسائية ببوحجلة", /* (v) */
  "jawhra sfax": "الجوهرة الرياضية النسائية بصفاقس", "jawhara sfax": "الجوهرة الرياضية النسائية بصفاقس", /* (v) */
  "ust": "الاتحاد الرياضي التونسي", "us tunisienne": "الاتحاد الرياضي التونسي",
  "jsk": "شبيبة القيروان", "js kairouan": "شبيبة القيروان", "ans tatouine": "الجمعية الرياضية النسائية بتطاوين",
  "ogc nice": "أو جي سي نيس", "ogc nice france": "أو جي سي نيس", "stade malherbe de caen": "ستاد مالهيرب كان", "fc dijon": "ديجون", "fc groningen": "خرونينغن",
  "grenoble foot": "غرونوبل فوت", "as saint etienne feminines": "سانت إتيان", "stade briochin": "ستاد بريوشان", "yverdon sport": "إيفردون سبورت", "sgs essen": "إس جي إس إيسن",
  "fa marseille": "إف إيه مرسيليا", "monaco united": "موناكو يونايتد", "as canne": "أيه إس كان",
  "club africain": "النادي الإفريقي", "esperance": "الترجي الرياضي", "esperance sportive de tunis": "الترجي الرياضي التونسي", "est": "الترجي الرياضي التونسي",
  "etoile sportive du sahel": "النجم الرياضي الساحلي", "ess": "النجم الرياضي الساحلي", "etoile du sahel": "النجم الرياضي الساحلي",
  "club sportif sfaxien": "النادي الصفاقسي", "css": "النادي الصفاقسي", "cs sfaxien": "النادي الصفاقسي", "stade tunisien": "الملعب التونسي", "st": "الملعب التونسي",
  "us monastir": "الاتحاد الرياضي المنستيري", "union sportive monastirienne": "الاتحاد الرياضي المنستيري", "asm": "الاتحاد الرياضي المنستيري",
  "as marsa": "الجمعية الرياضية بالمرسى", "as banlieue": "الجمعية الرياضية للضاحية الجنوبية", "us ben guerdane": "الاتحاد الرياضي ببن قردان",
  "cs hammam lif": "النادي الرياضي بحمام الأنف", "as djerba": "الجمعية الرياضية بجربة", "ca bizertin": "النادي البنزرتي", "club athletique bizertin": "النادي البنزرتي",
  "es sahel": "النجم الرياضي الساحلي", "es tunis": "الترجي الرياضي التونسي",
}

const CLUBS_NOSPACE: Record<string, string> = Object.fromEntries(Object.entries(CLUBS).map(([k, v]) => [k.replace(/ /g, ""), v]))

const DIG: [string, string][] = [["ch", "ش"], ["kh", "خ"], ["gh", "غ"], ["dh", "ذ"], ["th", "ث"], ["sh", "ش"], ["ph", "ف"], ["dj", "ج"], ["ou", "و"], ["oo", "و"], ["ss", "س"], ["tt", "ت"], ["ll", "ل"], ["mm", "م"], ["nn", "ن"], ["rr", "ر"], ["ee", "ي"], ["ai", "ي"], ["ei", "ي"]]
const SINGLE: Record<string, string> = { b: "ب", c: "ك", d: "د", f: "ف", g: "ق", h: "ه", j: "ج", k: "ك", l: "ل", m: "م", n: "ن", p: "ب", q: "ق", r: "ر", s: "س", t: "ت", v: "ف", w: "و", x: "كس", z: "ز" }

function wordToArabic(w: string): string {
  if (WORDS[w]) return WORDS[w]
  let out = "", i = 0
  const isV = (c: string) => "aeiouy".includes(c)
  while (i < w.length) {
    const two = w.slice(i, i + 2)
    const d = DIG.find(x => x[0] === two)
    if (d) { out += d[1]; i += 2; continue }
    const c = w[i], start = i === 0
    if (c === "a") out += start ? "أ" : "ا"
    else if (c === "e") { if (start) out += "إ"; else if (i === w.length - 1) out += "" }
    else if (c === "i") out += start ? "إ" : "ي"
    else if (c === "o" || c === "u") out += start ? "أ" : "و"
    else if (c === "y") out += isV(w[i + 1] || "") || start ? "ي" : "ي"
    else out += SINGLE[c] ?? ""
    i++
  }
  return out
}

export function arName(name: string): string {
  const s = strip(name)
  if (!s) return ""
  const words = s.split(" ").filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    // "El Gharbi" / "Ben Salem": a particle sticks to the next word
    if ((w === "el" || w === "al") && words[i + 1]) { out.push(wordToArabic(words[i + 1]).replace(/^ال/, "ال")); i++; continue }
    out.push(wordToArabic(w))
  }
  return out.join(" ")
}

export function arClub(team: string): string {
  const s = strip(team)
  if (!s) return ""
  // match ignoring spaces, so "BO U HAJ LA", "Bou Hajla" and "Bouhajla" are the same club
  return CLUBS[s] ?? CLUBS_NOSPACE[s.replace(/ /g, "")] ?? arName(team)
}
