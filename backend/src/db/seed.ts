/**
 * Demo data (all people, clinics and medical data are FICTIONAL test data).
 *
 * Demo accounts:
 *   patient@emhana.kz / Patient123
 *   doctor@emhana.kz  / Doctor123   (therapist, today's schedule)
 *   admin@emhana.kz   / Admin123
 *
 * Run: npm run db:seed   (only seeds an empty database)
 */
import bcrypt from "bcryptjs";
import { count } from "drizzle-orm";
import { pathToFileURL } from "node:url";
import { LAB_TESTS, REGIONS, SPECIALTIES, labStatus, type SpecialtyCode } from "../lib/catalog.js";
import { addDays, addMinutes, now, startOfDay } from "../lib/time.js";
import { daySlots } from "../services/booking.js";
import { closeDb, db, runMigrations } from "./client.js";
import { appointments, auditLog, clinics, doctors, labResults, medicalRecords, notifications, patients, regions, users } from "./schema.js";

// All clinics are FICTIONAL (invented names, approximate coordinates on real streets) — demo data only.
type ClinicKind = "clinic" | "hospital" | "trauma";
const CLINICS: [key: string, region: string, name: string, address: string, lat: number, lon: number, kind?: ClinicKind, district?: string][] = [
  ["saryarka", "astana", "Сарыарқа емханасы", "Сарыарқа даңғылы, 15", 51.1801, 71.41, "clinic", "Сарыарқа ауданы"],
  ["esil", "astana", "Есіл қалалық емханасы", "Мәңгілік Ел даңғылы, 40", 51.0925, 71.418, "clinic", "Есіл ауданы"],
  ["astana_hosp", "astana", "Қалалық көпбейінді аурухана", "Абай даңғылы, 66", 51.15, 71.49, "hospital", "Алматы ауданы"],
  ["alatau", "almaty", "Алатау емханасы", "Абай даңғылы, 120", 43.238, 76.905, "clinic", "Бостандық ауданы"],
  ["medeu", "almaty", "Медеу емханасы", "Достық даңғылы, 85", 43.245, 76.96, "clinic", "Медеу ауданы"],
  ["ontustik", "shymkent", "Оңтүстік емханасы", "Тәуке хан даңғылы, 30", 42.32, 69.595, "clinic", "Әл-Фараби ауданы"],
  ["ortalyk", "karaganda", "Орталық емхана", "Бұқар жырау даңғылы, 50", 49.806, 73.087, "clinic", "Қазыбек би ауданы"],
  // Almaty: one demo clinic per district + a hospital and a trauma point
  ["almaly", "almaty", "Алмалы отбасылық емханасы", "Төле би көшесі, 95", 43.2545, 76.9205, "clinic", "Алмалы ауданы"],
  ["auezov", "almaty", "Әуезов қалалық емханасы", "Жандосов көшесі, 160", 43.2265, 76.8650, "clinic", "Әуезов ауданы"],
  ["zhetysu", "almaty", "Жетісу емханасы", "Сүйінбай даңғылы, 50", 43.2790, 76.9360, "clinic", "Жетісу ауданы"],
  ["turksib", "almaty", "Түрксіб аудандық емханасы", "Сейфуллин даңғылы, 30", 43.3100, 76.9560, "clinic", "Түрксіб ауданы"],
  ["nauryzbay", "almaty", "Наурызбай емханасы", "Шаляпин көшесі, 200", 43.2050, 76.8000, "clinic", "Наурызбай ауданы"],
  ["alatau_d", "almaty", "Алатау ауданының емханасы", "Рысқұлов даңғылы, 300", 43.2860, 76.8300, "clinic", "Алатау ауданы"],
  ["almaty_hosp", "almaty", "Алматы көпбейінді ауруханасы", "Райымбек даңғылы, 200", 43.2630, 76.9000, "hospital", "Алмалы ауданы"],
  ["almaty_trauma", "almaty", "Бостандық травматология пункті", "Тимирязев көшесі, 50", 43.2250, 76.9050, "trauma", "Бостандық ауданы"],
];

const DOCTORS: [name: string, spec: SpecialtyCode, clinic: string, room: string, exp: number, email?: string][] = [
  ["Айгерім Сейтқалиева", "therapy", "saryarka", "101", 12, "doctor@emhana.kz"],
  ["Динара Оспанова", "cardiology", "saryarka", "201", 15],
  ["Әсел Төлегенова", "neurology", "saryarka", "203", 11],
  ["Бауыржан Ахметов", "ent", "saryarka", "104", 8],
  ["Мәдина Серікқызы", "dermatology", "saryarka", "301", 7],
  ["Ерлан Жұмабаев", "therapy", "esil", "102", 6],
  ["Нұрлан Қасымов", "cardiology", "esil", "202", 9],
  ["Гүлнар Исаева", "gastro", "esil", "205", 14],
  ["Арман Бекболатов", "ophthalmology", "esil", "302", 10],
  ["Сәуле Әміржанова", "ent", "esil", "106", 5],
  ["Қайрат Байжанов", "neurology", "esil", "204", 16],
  ["Тимур Нұрғалиев", "traumatology", "astana_hosp", "1-05", 13],
  ["Ақан Сұлтанов", "traumatology", "astana_hosp", "1-07", 4],
  ["Жібек Оразова", "therapy", "alatau", "110", 9],
  ["Серік Әлімов", "cardiology", "alatau", "210", 18],
  ["Айжан Төлеуова", "ent", "alatau", "112", 6],
  ["Бақыт Ермеков", "therapy", "medeu", "101", 11],
  ["Салтанат Жүсіпова", "gastro", "medeu", "207", 8],
  ["Дархан Ибраев", "ophthalmology", "medeu", "305", 12],
  ["Назерке Абдрахманова", "dermatology", "medeu", "303", 5],
  ["Нұржан Құлмаханов", "therapy", "ontustik", "101", 10],
  ["Гүлмира Сапарбаева", "cardiology", "ontustik", "201", 17],
  ["Ерболат Жолдасов", "traumatology", "ontustik", "105", 9],
  ["Ботагөз Иманова", "neurology", "ontustik", "203", 7],
  ["Виктория Ким", "therapy", "ortalyk", "101", 14],
  ["Олжас Рахимов", "ent", "ortalyk", "108", 6],
  // Almaty district clinics
  ["Ләйлә Бекова", "therapy", "almaly", "104", 12],
  ["Ғабит Нұрпейісов", "neurology", "almaly", "212", 15],
  ["Райхан Жаксылықова", "therapy", "auezov", "101", 7],
  ["Ринат Ғалымжанов", "ent", "auezov", "108", 9],
  ["Мадина Әбілқасым", "dermatology", "auezov", "305", 6],
  ["Ерік Тұрсынов", "therapy", "zhetysu", "103", 19],
  ["Шынар Қалиева", "gastro", "zhetysu", "206", 10],
  ["Әлібек Мұхтаров", "therapy", "turksib", "102", 8],
  ["Ақмарал Сыздықова", "ophthalmology", "turksib", "301", 13],
  ["Жанна Ормантаева", "therapy", "nauryzbay", "101", 5],
  ["Данияр Қожахметов", "cardiology", "nauryzbay", "204", 11],
  ["Гаухар Темірбекова", "therapy", "alatau_d", "105", 9],
  ["Мұрат Есенов", "ent", "alatau_d", "110", 14],
  ["Асқар Байбосынов", "cardiology", "almaty_hosp", "2-12", 21],
  ["Әсем Нұрмағамбет", "neurology", "almaty_hosp", "3-04", 12],
  ["Бекзат Оңғарбаев", "traumatology", "almaty_hosp", "1-02", 10],
  ["Ілияс Тоқтаров", "traumatology", "almaty_trauma", "1", 16],
];
/** Specialists whose next working days are fully booked (shows why comparing clinics matters). */
const BUSY: Record<string, number> = { "Динара Оспанова": 6, "Бауыржан Ахметов": 6, "Әсел Төлегенова": 5 };

const FIRST = ["Әлия", "Санжар", "Жанар", "Дәулет", "Ләззат", "Ержан", "Камила", "Ақбота", "Ғалым", "Перизат", "Руслан", "Индира",
  "Айдана", "Нұрсұлтан", "Мөлдір", "Асхат", "Гүлжан", "Бекзат", "Айым", "Олжас", "Сабина", "Мирас", "Толғанай", "Ерасыл",
  "Аружан", "Самат", "Дана", "Әділет", "Нұрай", "Темірлан", "Зарина", "Жандос", "Әйгерім", "Қуаныш", "Балжан", "Абылай", "Томирис", "Жансая", "Ислам", "Сымбат"];
const LAST_M = ["Қайратұлы", "Бақытұлы", "Маратұлы", "Ерланұлы", "Серікұлы"];
const LAST_F = ["Әбенова", "Серікова", "Нұрланова", "Сапарова", "Маратқызы"];
const FEMALE = new Set(["Әлия", "Жанар", "Ләззат", "Камила", "Ақбота", "Перизат", "Индира", "Айдана", "Мөлдір", "Гүлжан", "Айым", "Сабина",
  "Толғанай", "Аружан", "Дана", "Нұрай", "Зарина", "Әйгерім", "Балжан", "Томирис", "Жансая", "Сымбат"]);

const DIAGNOSES: Record<SpecialtyCode, string[]> = {
  therapy: ["ЖРВИ", "Тұмау", "Темір тапшылығы анемиясы"], cardiology: ["Артериялық гипертензия I дәреже", "Синустық тахикардия"],
  neurology: ["Шиеленіс типті бас ауруы", "Мигрень"], ent: ["Жедел фарингит", "Отит"],
  gastro: ["Созылмалы гастрит", "Функционалды диспепсия"], dermatology: ["Атопиялық дерматит", "Акне"],
  ophthalmology: ["Миопия", "Конъюнктивит"], traumatology: ["Тобық байламының созылуы", "Остеохондроз"],
};
const COMPLAINTS: Record<SpecialtyCode, string> = {
  therapy: "Дене қызуы, әлсіздік, жөтел", cardiology: "Қан қысымының көтерілуі, жүрек соғуы", neurology: "Бас ауруы, ұйқының бұзылуы",
  ent: "Тамақ ауруы, жұтынғанда ауырсыну", gastro: "Тамақтан кейін асқазан ауыруы", dermatology: "Терідегі бөртпе, қышу",
  ophthalmology: "Көздің талуы, бұлдырауы", traumatology: "Тізенің ауыруы, ісіну",
};

export async function seedIfEmpty(): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n > 0) return false;

  let s = 2026;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

  const [adminPw, doctorPw, patientPw] = await Promise.all(["Admin123", "Doctor123", "Patient123"].map((p) => bcrypt.hash(p, 10)));

  const regionRows = await db.insert(regions).values(REGIONS.map(([code, name, centerCity, lat, lon]) => ({ code, name, centerCity, lat, lon }))).returning();
  const regionId = (code: string) => regionRows.find((r) => r.code === code)!.id;
  const clinicRows = await db.insert(clinics).values(CLINICS.map(([, r, name, address, lat, lon, kind, district], i) => ({
    regionId: regionId(r), name, address, lat, lon, kind: kind ?? "clinic", district: district ?? "",
    phone: `+7727${String(3000000 + i * 15485).slice(0, 7)}`,
    hours: kind === "hospital" || kind === "trauma" ? "Тәулік бойы" : "Дс–Жм 08:00–20:00, Сб 09:00–14:00",
  }))).returning();
  const clinicId = (key: string) => clinicRows[CLINICS.findIndex((c) => c[0] === key)].id;

  await db.insert(users).values({ email: "admin@emhana.kz", fullName: "Әкімші Жүйе", passwordHash: adminPw, role: "ADMIN" });

  const docUsers = await db.insert(users).values(DOCTORS.map(([name, , , , , email], i) => ({
    email: email ?? `doctor${i + 1}@emhana.kz`, fullName: name, passwordHash: doctorPw, role: "DOCTOR" as const, phone: `+7701${String(1000000 + i * 7919).slice(0, 7)}`,
  }))).returning();
  const docRows = await db.insert(doctors).values(DOCTORS.map(([, spec, clinic, room, exp], i) => ({
    userId: docUsers[i].id, specialty: spec, clinicId: clinicId(clinic), room, experienceYears: exp,
    bio: `${exp} жыл тәжірибе. ${SPECIALTIES[spec].about}.`,
  }))).returning();

  // patients: main demo patient + 40 generated
  const patientSeed = [{ email: "patient@emhana.kz", fullName: "Айдана Серікова", gender: "female", birth: "2003-04-12", region: "astana" }]
    .concat([...FIRST, ...FIRST, ...FIRST].map((f, i) => ({
      email: `p${i + 1}@emhana.kz`, fullName: `${f} ${FEMALE.has(f) ? pick(LAST_F) : pick(LAST_M)}`, gender: FEMALE.has(f) ? "female" : "male",
      birth: `${int(1950, 2012)}-${String(int(1, 12)).padStart(2, "0")}-${String(int(1, 28)).padStart(2, "0")}`,
      region: pick(["astana", "astana", "almaty", "shymkent", "karaganda"]),
    })));
  const patUsers = await db.insert(users).values(patientSeed.map((p, i) => ({
    email: p.email, fullName: p.fullName, passwordHash: patientPw, role: "PATIENT" as const, phone: `+7702${String(2000000 + i * 104729).slice(0, 7)}`,
  }))).returning();
  const patRows = await db.insert(patients).values(patientSeed.map((p, i) => ({
    userId: patUsers[i].id, birthDate: p.birth, gender: p.gender, regionId: regionId(p.region),
    bloodType: pick(["O(I)+", "A(II)+", "B(III)+", "AB(IV)+", "A(II)-"]),
    allergies: i === 0 ? "Пенициллин" : rand() < 0.2 ? "Шаң, гүл тозаңы" : "", chronicConditions: i === 0 ? "" : rand() < 0.15 ? "Артериялық гипертензия" : "",
    address: i === 0 ? "Астана, Сарыарқа ауданы (демо)" : "",
  }))).returning();
  const main = patRows[0];

  const today = startOfDay(now());
  const apptRows: (typeof appointments.$inferInsert)[] = [];
  const recordRows: (typeof medicalRecords.$inferInsert)[] = [];
  const labRows: (typeof labResults.$inferInsert)[] = [];

  // ---- history: last 28 days of completed / no-show visits
  // A patient visits at most once a week (realistic medical history, not 20 visits a month).
  const lastVisit = new Map<number, number>();
  for (let back = 28; back >= 1; back--) {
    const day = addDays(today, -back);
    if (day.getDay() === 0) continue;
    for (const d of docRows) {
      const slots = daySlots(d, day);
      for (let k = int(2, 5); k > 0; k--) {
        const p = patRows[int(1, patRows.length - 1)];
        if ((lastVisit.get(p.id) ?? 999) - back < 7) continue;
        lastVisit.set(p.id, back);
        const start = slots.splice(int(0, slots.length - 1), 1)[0];
        const status = rand() < 0.08 ? "NO_SHOW" as const : "COMPLETED" as const;
        apptRows.push({ patientId: p.id, doctorId: d.id, startAt: start, endAt: addMinutes(start, d.slotMinutes), status,
          reason: COMPLAINTS[d.specialty as SpecialtyCode], urgency: pick(["GREEN", "GREEN", "YELLOW", "ORANGE"] as const) });
      }
    }
  }
  // ---- today's schedule for the demo doctor + bookings for upcoming days
  const demoDoc = docRows[0];
  const todaySlots = daySlots(demoDoc, today);
  todaySlots.slice(0, 8).forEach((start, i) => {
    const p = patRows[i + 2];
    apptRows.push({ patientId: p.id, doctorId: demoDoc.id, startAt: start, endAt: addMinutes(start, 20),
      status: start < now() ? (i % 4 === 3 ? "NO_SHOW" : "COMPLETED") : i % 2 ? "CONFIRMED" : "BOOKED",
      reason: pick(["Дене қызуы 38, жөтел", "Әлсіздік, бас айналу", "Анықтама алу", "Қан қысымы көтеріледі"]), urgency: i === 2 ? "ORANGE" : "GREEN" });
  });
  // busy specialists: fill the next N working days
  for (const d of docRows) {
    const busyDays = BUSY[docUsers.find((u) => u.id === d.userId)!.fullName] ?? 0;
    let day = addDays(today, -1), filled = 0;
    while (filled < busyDays) {
      day = addDays(day, 1);
      if (day.getDay() === 0) continue;
      filled++;
      daySlots(d, day).filter((st) => st > now()).forEach((start, i) => {
        apptRows.push({ patientId: patRows[5 + ((i + filled * 7) % 30)].id, doctorId: d.id, startAt: start, endAt: addMinutes(start, d.slotMinutes),
          status: "BOOKED", reason: "Жоспарлы қабылдау", urgency: "GREEN" });
      });
    }
  }
  // ---- the main demo patient: 3 past visits + 1 upcoming
  const mainVisits: [number, SpecialtyCode, number][] = [[3, "ent", 25], [0, "therapy", 12], [1, "cardiology", 5]];
  for (const [docIdx, spec, daysAgo] of mainVisits) {
    let day = addDays(today, -daysAgo); if (day.getDay() === 0) day = addDays(day, -1);
    const start = addMinutes(startOfDay(day), 10 * 60 + 40);
    apptRows.push({ patientId: main.id, doctorId: docRows[docIdx].id, startAt: start, endAt: addMinutes(start, 20), status: "COMPLETED",
      reason: COMPLAINTS[spec], urgency: "GREEN" });
  }
  let up = addDays(today, 2); if (up.getDay() === 0) up = addDays(up, 1);
  apptRows.push({ patientId: main.id, doctorId: docRows[0].id, startAt: addMinutes(startOfDay(up), 11 * 60), endAt: addMinutes(startOfDay(up), 11 * 60 + 20),
    status: "CONFIRMED", reason: "Қан талдауының нәтижесін талқылау", urgency: "GREEN" });

  const inserted: (typeof appointments.$inferSelect)[] = [];
  for (let i = 0; i < apptRows.length; i += 500) inserted.push(...await db.insert(appointments).values(apptRows.slice(i, i + 500)).returning());

  // ---- medical records for completed visits, labs for some therapy visits
  for (const a of inserted.filter((x) => x.status === "COMPLETED")) {
    const d = docRows.find((x) => x.id === a.doctorId)!;
    const spec = d.specialty as SpecialtyCode;
    const diag = a.patientId === main.id ? ({ ent: "Жедел фарингит", therapy: "Темір тапшылығы анемиясы (жеңіл)", cardiology: "Синустық тахикардия, функционалды" } as Record<string, string>)[spec] ?? pick(DIAGNOSES[spec]) : pick(DIAGNOSES[spec]);
    recordRows.push({ patientId: a.patientId, doctorId: d.id, appointmentId: a.id, complaints: a.reason, diagnosis: diag,
      conclusion: a.patientId === main.id && spec === "therapy" ? "Гемоглобин аздап төмен. Тамақтануды түзету, 1 айдан кейін қайталап тексеру ұсынылды." : "Жағдайы қанағаттанарлық. Ұсыныстар берілді.",
      prescription: a.patientId === main.id && spec === "ent" ? "Жылы сусын, тамақты шаю, 5 күн. Қайта қаралу — қажет болса." : "Дәрігер ұсыныстары бойынша.",
      createdAt: a.endAt });
    if (spec === "therapy" && (a.patientId === main.id || rand() < 0.35)) {
      for (const code of ["HGB", "WBC", "ESR", "GLU", "CHOL"]) {
        const t = LAB_TESTS[code];
        const v = a.patientId === main.id
          ? ({ HGB: 112, WBC: 6.4, ESR: 9, GLU: 4.8, CHOL: 4.6 } as Record<string, number>)[code]
          : Math.round((t.min + (t.max - t.min) * (rand() * 1.3 - 0.15)) * 10) / 10;
        labRows.push({ patientId: a.patientId, doctorId: d.id, testCode: code, testName: t.name, value: v, unit: t.unit,
          refMin: t.min, refMax: t.max, status: labStatus(v, t.min, t.max), takenAt: a.startAt });
      }
    }
  }
  // an older lab series for the demo patient (shows a trend chart)
  for (const [daysAgo, hgb] of [[120, 108], [75, 110], [40, 115]] as const) {
    const t = LAB_TESTS.HGB;
    labRows.push({ patientId: main.id, doctorId: docRows[0].id, testCode: "HGB", testName: t.name, value: hgb, unit: t.unit, refMin: t.min, refMax: t.max,
      status: labStatus(hgb, t.min, t.max), takenAt: addMinutes(addDays(today, -daysAgo), 9 * 60) });
  }
  for (let i = 0; i < recordRows.length; i += 500) await db.insert(medicalRecords).values(recordRows.slice(i, i + 500));
  for (let i = 0; i < labRows.length; i += 500) await db.insert(labResults).values(labRows.slice(i, i + 500));

  await db.insert(notifications).values([
    { userId: patUsers[0].id, type: "lab", title: "Жаңа талдау нәтижесі", body: "Жалпы қан талдауы: гемоглобин қалыптан аздап төмен", link: "/patient/labs", createdAt: addDays(now(), -12) },
    { userId: patUsers[0].id, type: "appointment", title: "Қабылдау расталды", body: "Айгерім Сейтқалиева, терапевт", link: "/patient/appointments", createdAt: addDays(now(), -1) },
    { userId: patUsers[0].id, type: "system", title: "AI көмекші қосылды", body: "Талдау терминдерін түсіндіріп, қай дәрігерге бару керегін айтады", link: "/patient/assistant", isRead: true, createdAt: addDays(now(), -20) },
    { userId: docUsers[0].id, type: "appointment", title: "Бүгін 8 қабылдау", body: "Кестеңізді тексеріңіз", link: "/doctor/schedule" },
  ]);

  // laboratory worker (role LAB)
  const [labUser] = await db.insert(users).values({ email: "lab@emhana.kz", fullName: "Гүлнұр Әбдіқадыр", passwordHash: await bcrypt.hash("Lab12345", 10), role: "LAB", phone: "+77015550101" }).returning();
  await db.insert(notifications).values({ userId: labUser.id, type: "system", title: "Зертхана кабинеті", body: "Нәтижелерді қолмен енгізуге немесе CSV файлмен жүктеуге болады", link: "/lab" });

  // audit trail history for the demo patient (who opened her medical card)
  await db.insert(auditLog).values([
    { userId: docUsers[0].id, role: "DOCTOR", action: "VIEW_CARD", patientId: main.id, createdAt: addMinutes(addDays(today, -12), 10 * 60 + 5) },
    { userId: docUsers[0].id, role: "DOCTOR", action: "ADD_RECORD", patientId: main.id, details: "Темір тапшылығы анемиясы", createdAt: addMinutes(addDays(today, -12), 10 * 60 + 18) },
    { userId: docUsers[0].id, role: "DOCTOR", action: "ADD_LAB", patientId: main.id, details: "HGB", createdAt: addMinutes(addDays(today, -12), 10 * 60 + 20) },
  ]);
  return true;
}

// Allow "npm run db:seed"
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runMigrations();
  console.log((await seedIfEmpty()) ? "Demo data created." : "Database is not empty — nothing to do (use npm run db:reset).");
  await closeDb();
}
