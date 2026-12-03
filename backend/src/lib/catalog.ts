/** Reference data: specialties, regions of Kazakhstan, lab tests with reference ranges. */

export const SPECIALTIES = {
  therapy: { name: "Терапевт", about: "Жалпы ауру, суық тию, температура, әлсіздік" },
  cardiology: { name: "Кардиолог", about: "Жүрек, қан қысымы, ырғақ" },
  neurology: { name: "Невролог", about: "Бас ауруы, бас айналу, ұйқы, жүйке" },
  ent: { name: "ЛОР", about: "Құлақ, тамақ, мұрын" },
  gastro: { name: "Гастроэнтеролог", about: "Асқазан, ішек, ас қорыту" },
  dermatology: { name: "Дерматолог", about: "Тері, бөртпе, қышу" },
  ophthalmology: { name: "Офтальмолог", about: "Көз, көру" },
  traumatology: { name: "Травматолог", about: "Жарақат, сынық, буын, арқа" },
} as const;
export type SpecialtyCode = keyof typeof SPECIALTIES;
export const SPECIALTY_CODES = Object.keys(SPECIALTIES) as SpecialtyCode[];

export const REGIONS: [code: string, name: string, city: string, lat: number, lon: number][] = [
  ["astana", "Астана қаласы", "Астана", 51.1694, 71.4491],
  ["almaty", "Алматы қаласы", "Алматы", 43.2389, 76.8897],
  ["shymkent", "Шымкент қаласы", "Шымкент", 42.3417, 69.5901],
  ["abai", "Абай облысы", "Семей", 50.4111, 80.2275],
  ["akmola", "Ақмола облысы", "Көкшетау", 53.2833, 69.3833],
  ["aktobe", "Ақтөбе облысы", "Ақтөбе", 50.2839, 57.167],
  ["almaty_reg", "Алматы облысы", "Қонаев", 43.8667, 77.0667],
  ["atyrau", "Атырау облысы", "Атырау", 47.1167, 51.8833],
  ["east_kz", "Шығыс Қазақстан облысы", "Өскемен", 49.9483, 82.6275],
  ["zhambyl", "Жамбыл облысы", "Тараз", 42.9, 71.3667],
  ["zhetysu", "Жетісу облысы", "Талдықорған", 45.0156, 78.3739],
  ["west_kz", "Батыс Қазақстан облысы", "Орал", 51.2333, 51.3667],
  ["karaganda", "Қарағанды облысы", "Қарағанды", 49.8019, 73.1021],
  ["kostanay", "Қостанай облысы", "Қостанай", 53.2144, 63.6246],
  ["kyzylorda", "Қызылорда облысы", "Қызылорда", 44.8528, 65.5092],
  ["mangystau", "Маңғыстау облысы", "Ақтау", 43.65, 51.16],
  ["pavlodar", "Павлодар облысы", "Павлодар", 52.2873, 76.9674],
  ["north_kz", "Солтүстік Қазақстан облысы", "Петропавл", 54.8667, 69.15],
  ["turkistan", "Түркістан облысы", "Түркістан", 43.2973, 68.2518],
  ["ulytau", "Ұлытау облысы", "Жезқазған", 47.7833, 67.7],
];

/** Common lab tests. Reference ranges are typical adult values (educational demo). */
export const LAB_TESTS: Record<string, { name: string; unit: string; min: number; max: number; explain: string }> = {
  HGB: { name: "Гемоглобин", unit: "г/л", min: 120, max: 160, explain: "Қандағы оттегі тасымалдайтын ақуыз. Төмен болса — анемия (қаназдық) белгісі болуы мүмкін." },
  WBC: { name: "Лейкоциттер", unit: "×10⁹/л", min: 4, max: 9, explain: "Ақ қан жасушалары, иммунитет. Жоғары болса — көбіне қабыну немесе инфекция белгісі." },
  RBC: { name: "Эритроциттер", unit: "×10¹²/л", min: 3.9, max: 5.5, explain: "Қызыл қан жасушалары. Гемоглобинмен бірге анемияны бағалауға қолданылады." },
  PLT: { name: "Тромбоциттер", unit: "×10⁹/л", min: 150, max: 400, explain: "Қанның ұюына жауап беретін жасушалар." },
  ESR: { name: "ЭТЖ (СОЭ)", unit: "мм/сағ", min: 2, max: 15, explain: "Эритроциттердің тұну жылдамдығы. Жоғарылауы қабынудың жалпы белгісі." },
  GLU: { name: "Глюкоза (қант)", unit: "ммоль/л", min: 3.9, max: 5.5, explain: "Қандағы қант деңгейі (аш қарынға). Жоғары болса — эндокринологқа көріну керек." },
  CHOL: { name: "Жалпы холестерин", unit: "ммоль/л", min: 3.0, max: 5.2, explain: "Майлар алмасуының көрсеткіші. Жоғары болса — жүрек-қан тамыр қаупі артады." },
  ALT: { name: "АЛТ", unit: "Б/л", min: 0, max: 41, explain: "Бауыр ферменті. Жоғарылауы бауыр жасушаларының зақымдануын көрсетуі мүмкін." },
  CRP: { name: "С-реактивті ақуыз", unit: "мг/л", min: 0, max: 5, explain: "Қабынудың сезімтал көрсеткіші." },
  TSH: { name: "ТТГ", unit: "мМЕ/л", min: 0.4, max: 4.0, explain: "Қалқанша безін реттейтін гормон." },
};

export const labStatus = (value: number, min: number, max: number) =>
  value < min ? "LOW" as const : value > max ? "HIGH" as const : "NORMAL" as const;
