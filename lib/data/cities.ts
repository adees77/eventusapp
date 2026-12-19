/**
 * Cities and the larger towns/villages of Kyrgyzstan where celebrations are booked. The id is a Latin
 * slug stored in Vendor.city / Event.city (the first three keep their old ids). Ordered by size inside
 * each region, the big three first; `searchCities` sorts by how well a name matches the typed text.
 */
import type { LText } from "./types";

type City = { id: string; name: LText; region: string };

const c = (id: string, ru: string, en: string, region: string): City => ({ id, name: { ru, en }, region });

export const KG_CITIES: City[] = [
  c("bishkek", "Бишкек", "Bishkek", "bishkek"),
  c("osh", "Ош", "Osh", "osh"),
  c("cholpon-ata", "Чолпон-Ата", "Cholpon-Ata", "issyk-kul"),
  // Чуйская область
  c("tokmok", "Токмок", "Tokmok", "chuy"),
  c("kara-balta", "Кара-Балта", "Kara-Balta", "chuy"),
  c("kant", "Кант", "Kant", "chuy"),
  c("kemin", "Кемин", "Kemin", "chuy"),
  c("shopokov", "Шопоков", "Shopokov", "chuy"),
  c("orlovka", "Орловка", "Orlovka", "chuy"),
  c("belovodskoe", "Беловодское", "Belovodskoye", "chuy"),
  c("sokuluk", "Сокулук", "Sokuluk", "chuy"),
  c("lebedinovka", "Лебединовка", "Lebedinovka", "chuy"),
  c("ivanovka", "Ивановка", "Ivanovka", "chuy"),
  c("kara-zhygach", "Кара-Жыгач", "Kara-Zhygach", "chuy"),
  c("novopavlovka", "Новопавловка", "Novopavlovka", "chuy"),
  c("tash-dobo", "Таш-Добо", "Tash-Dobo", "chuy"),
  c("koi-tash", "Кой-Таш", "Koi-Tash", "chuy"),
  c("kaindy", "Каинды", "Kaindy", "chuy"),
  c("bystrovka", "Быстровка", "Bystrovka", "chuy"),
  c("kegeti", "Кегети", "Kegeti", "chuy"),
  c("alamedin", "Аламедин", "Alamedin", "chuy"),
  c("chui", "Чуй", "Chui", "chuy"),
  // Иссык-Кульская область
  c("karakol", "Каракол", "Karakol", "issyk-kul"),
  c("balykchy", "Балыкчы", "Balykchy", "issyk-kul"),
  c("bosteri", "Бостери", "Bosteri", "issyk-kul"),
  c("tamchy", "Тамчы", "Tamchy", "issyk-kul"),
  c("kara-oi", "Кара-Ой", "Kara-Oi", "issyk-kul"),
  c("ananyevo", "Ананьево", "Ananyevo", "issyk-kul"),
  c("tyup", "Тюп", "Tyup", "issyk-kul"),
  c("kyzyl-suu", "Кызыл-Суу", "Kyzyl-Suu", "issyk-kul"),
  c("bokonbaevo", "Боконбаево", "Bokonbaevo", "issyk-kul"),
  c("tamga", "Тамга", "Tamga", "issyk-kul"),
  c("barskoon", "Барскоон", "Barskoon", "issyk-kul"),
  c("jeti-oguz", "Джети-Огуз", "Jeti-Oguz", "issyk-kul"),
  c("teploklyuchenka", "Теплоключенка", "Teploklyuchenka", "issyk-kul"),
  c("grigorievka", "Григорьевка", "Grigorievka", "issyk-kul"),
  c("sary-oi", "Сары-Ой", "Sary-Oi", "issyk-kul"),
  c("chok-tal", "Чок-Тал", "Chok-Tal", "issyk-kul"),
  // Нарынская область
  c("naryn", "Нарын", "Naryn", "naryn"),
  c("at-bashy", "Ат-Башы", "At-Bashy", "naryn"),
  c("kochkor", "Кочкор", "Kochkor", "naryn"),
  c("chaek", "Чаек", "Chaek", "naryn"),
  c("kazarman", "Казарман", "Kazarman", "naryn"),
  c("baetov", "Баетов", "Baetov", "naryn"),
  // Таласская область
  c("talas", "Талас", "Talas", "talas"),
  c("pokrovka", "Покровка", "Pokrovka", "talas"),
  c("kyzyl-adyr", "Кызыл-Адыр", "Kyzyl-Adyr", "talas"),
  c("bakai-ata", "Бакай-Ата", "Bakai-Ata", "talas"),
  c("manas", "Манас", "Manas", "talas"),
  // Ошская область
  c("uzgen", "Узген", "Uzgen", "osh-region"),
  c("kara-suu", "Кара-Суу", "Kara-Suu", "osh-region"),
  c("nookat", "Ноокат", "Nookat", "osh-region"),
  c("aravan", "Араван", "Aravan", "osh-region"),
  c("kara-kulja", "Кара-Кульджа", "Kara-Kulja", "osh-region"),
  c("gulcha", "Гульча", "Gulcha", "osh-region"),
  c("daroot-korgon", "Дароот-Коргон", "Daroot-Korgon", "osh-region"),
  c("sary-tash", "Сары-Таш", "Sary-Tash", "osh-region"),
  c("kyzyl-kyshtak", "Кызыл-Кыштак", "Kyzyl-Kyshtak", "osh-region"),
  c("topoliny", "Тополиный", "Topoliny", "osh-region"),
  // Джалал-Абадская область
  c("jalal-abad", "Джалал-Абад", "Jalal-Abad", "jalal-abad"),
  c("tash-kumyr", "Таш-Кумыр", "Tash-Kumyr", "jalal-abad"),
  c("mailuu-suu", "Майлуу-Суу", "Mailuu-Suu", "jalal-abad"),
  c("kara-kul", "Кара-Куль", "Kara-Kul", "jalal-abad"),
  c("kok-jangak", "Кок-Жангак", "Kok-Jangak", "jalal-abad"),
  c("kerben", "Кербен", "Kerben", "jalal-abad"),
  c("toktogul", "Токтогул", "Toktogul", "jalal-abad"),
  c("bazar-korgon", "Базар-Коргон", "Bazar-Korgon", "jalal-abad"),
  c("massy", "Массы", "Massy", "jalal-abad"),
  c("suzak", "Сузак", "Suzak", "jalal-abad"),
  c("kochkor-ata", "Кочкор-Ата", "Kochkor-Ata", "jalal-abad"),
  c("arslanbob", "Арсланбоб", "Arslanbob", "jalal-abad"),
  c("ala-buka", "Ала-Бука", "Ala-Buka", "jalal-abad"),
  c("kanysh-kiya", "Каныш-Кыя", "Kanysh-Kiya", "jalal-abad"),
  c("shamaldy-sai", "Шамалды-Сай", "Shamaldy-Sai", "jalal-abad"),
  // Баткенская область
  c("batken", "Баткен", "Batken", "batken"),
  c("kyzyl-kiya", "Кызыл-Кия", "Kyzyl-Kiya", "batken"),
  c("sulukta", "Сулюкта", "Sulukta", "batken"),
  c("isfana", "Исфана", "Isfana", "batken"),
  c("kadamjay", "Кадамжай", "Kadamjay", "batken"),
  c("aidarken", "Айдаркен", "Aidarken", "batken"),
  c("pulgon", "Пулгон", "Pulgon", "batken"),
];

/** id → name, the shape the app has always used (`l(CITIES[id])`) */
export const CITY_NAMES: Record<string, LText> = Object.fromEntries(KG_CITIES.map((x) => [x.id, x.name]));

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[‐-―-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Cities for a search box: the name (or a word of it) starts with the query first, then names that only
 * contain it. One letter shows the cities on that letter. Russian and Latin spellings both match.
 */
export function searchCities(query: string, limit = 200): City[] {
  const q = norm(query);
  if (!q) return KG_CITIES.slice(0, limit);
  const scored: [City, number][] = [];
  KG_CITIES.forEach((city, i) => {
    let best = Infinity;
    for (const name of [city.name.ru, city.name.en]) {
      const n = norm(name);
      if (n.startsWith(q)) best = Math.min(best, 0);
      else if (n.split(" ").some((w) => w.startsWith(q))) best = Math.min(best, 1);
      else if (q.length > 1 && n.includes(q)) best = Math.min(best, 2);
    }
    // the big three keep their place on top of their tier; the rest go in alphabetical order
    if (best < Infinity) scored.push([city, best * 1000 + (i < 3 ? i : 3)]);
  });
  return scored
    .sort((a, b) => a[1] - b[1] || a[0].name.ru.localeCompare(b[0].name.ru, "ru"))
    .slice(0, limit)
    .map(([city]) => city);
}
