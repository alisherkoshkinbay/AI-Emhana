/** Kazakh validation messages for zod (the default ones are English). Custom messages in schemas still win. */
import { z } from "zod";

const FIELD: Record<string, string> = {
  q: "Іздеу сөзі", email: "Email", password: "Құпиясөз", fullName: "Аты-жөні", phone: "Телефон", birthDate: "Туған күні",
  message: "Хабарлама", symptoms: "Белгілер", value: "Мәні", diagnosis: "Диагноз", room: "Кабинет", csv: "Файл",
};
export const fieldName = (path: PropertyKey[]) => FIELD[String(path[path.length - 1] ?? "")] ?? (path.join(".") || "Дерек");

z.config({
  customError: (iss) => {
    switch (iss.code) {
      case "too_big": return iss.origin === "string" ? `тым ұзын (ең көбі ${iss.maximum} таңба)` : `тым үлкен (ең көбі ${iss.maximum})`;
      case "too_small": return iss.origin === "string" ? `тым қысқа (кемінде ${iss.minimum} таңба)` : iss.origin === "array" ? "кемінде бір мән керек" : `тым кіші (кемінде ${iss.minimum})`;
      case "invalid_type": return iss.input === undefined ? "толтырылмаған" : "түрі қате";
      case "invalid_format": return iss.format === "email" ? "email форматы қате" : iss.format === "date" ? "күн форматы қате (ЖЖЖЖ-АА-КК)" : "форматы қате";
      case "invalid_value": return "рұқсат етілмеген мән";
      default: return "қате мән";
    }
  },
});
