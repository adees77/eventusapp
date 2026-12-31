/**
 * Invitation templates: a visual style plus ready wording for an occasion.
 * Picking a template copies the texts into a new Invitation in the current
 * locale — after that the invitation is the user's own and edits freely.
 */
import { designFromLegacy, themeById } from "@/lib/invitations/design";
import { PHOTOS, unsplash } from "./seed/photos";
import type { Invitation, InvitationOccasion, InvitationStyle, LText } from "./types";

export interface InvitationTemplate {
  id: string;
  occasion: InvitationOccasion;
  style: InvitationStyle;
  name: LText;
  heading: LText;
  names: LText;
  message: LText;
  dressCode?: LText;
  time: string;
  photo?: string;
  themeId?: string;
}

export const OCCASIONS: InvitationOccasion[] = ["wedding", "kyzUzatuu", "birthday", "jubilee", "sunnot", "corporate"];
export const STYLES: InvitationStyle[] = ["classic", "minimal", "night", "arch", "ornament", "photo"];

const weddingMessage: LText = {
  ru: "С радостью приглашаем вас разделить с нами самый важный день — день нашей свадьбы.",
  en: "We would be delighted to have you with us on the most important day of our lives — our wedding day.",
};

export const INVITATION_TEMPLATES: InvitationTemplate[] = [
  {
    id: "t-wedding-classic",
    occasion: "wedding",
    style: "classic",
    name: { ru: "Классика", en: "Classic" },
    heading: { ru: "Приглашение на свадьбу", en: "Wedding invitation" },
    names: { ru: "Айгерим и Тимур", en: "Aigerim & Timur" },
    message: weddingMessage,
    dressCode: { ru: "Вечерний, пастельные тона", en: "Evening wear, pastel tones" },
    time: "17:00",
  },
  {
    id: "t-wedding-arch",
    occasion: "wedding",
    style: "arch",
    name: { ru: "Арка", en: "Arch" },
    heading: { ru: "Мы женимся", en: "We are getting married" },
    names: { ru: "Айгерим и Тимур", en: "Aigerim & Timur" },
    message: {
      ru: "Будем счастливы видеть вас среди самых близких в день, когда начнётся наша семья.",
      en: "It would mean the world to have you among our closest people on the day our family begins.",
    },
    time: "16:00",
  },
  {
    id: "t-wedding-photo",
    occasion: "wedding",
    style: "photo",
    name: { ru: "С фотографией", en: "With a photo" },
    heading: { ru: "Свадьба", en: "Wedding" },
    names: { ru: "Айгерим и Тимур", en: "Aigerim & Timur" },
    message: weddingMessage,
    time: "17:00",
    photo: unsplash(PHOTOS.decor[0], 1000, 700),
  },
  {
    id: "t-kyz-ornament",
    occasion: "kyzUzatuu",
    style: "ornament",
    name: { ru: "Орнамент", en: "Ornament" },
    heading: { ru: "Кыз узатуу", en: "Kyz uzatuu" },
    names: { ru: "Айгерим", en: "Aigerim" },
    message: {
      ru: "Приглашаем вас на проводы нашей дочери. Ждём вас, чтобы вместе благословить её в новую жизнь.",
      en: "Please join us as we see our daughter off to her new family and give her our blessing.",
    },
    dressCode: { ru: "Национальные мотивы приветствуются", en: "National motifs are welcome" },
    time: "18:00",
  },
  {
    id: "t-sunnot-ornament",
    occasion: "sunnot",
    style: "ornament",
    name: { ru: "Орнамент", en: "Ornament" },
    heading: { ru: "Сүннөт той", en: "Sunnot toi" },
    names: { ru: "Алихан", en: "Alikhan" },
    message: {
      ru: "Приглашаем вас на сүннөт той нашего сына. Ваше присутствие — лучший подарок для нашей семьи.",
      en: "You are invited to our son's sunnot toi. Your presence is the best gift for our family.",
    },
    time: "13:00",
  },
  {
    id: "t-birthday-minimal",
    occasion: "birthday",
    style: "minimal",
    name: { ru: "Минимал", en: "Minimal" },
    heading: { ru: "День рождения", en: "Birthday" },
    names: { ru: "Дана, 30", en: "Dana, 30" },
    message: {
      ru: "Отмечаем тридцать — без лишнего пафоса, но с хорошей музыкой и любимыми людьми.",
      en: "Turning thirty — no fuss, just good music and the people I love.",
    },
    time: "19:00",
  },
  {
    id: "t-birthday-night",
    occasion: "birthday",
    style: "night",
    name: { ru: "Вечер", en: "Evening" },
    heading: { ru: "Приглашение на праздник", en: "You are invited" },
    names: { ru: "Нурсултан", en: "Nursultan" },
    message: {
      ru: "Будем рады видеть вас на ужине в честь моего дня рождения.",
      en: "I'd be glad to see you at a dinner in honour of my birthday.",
    },
    dressCode: { ru: "Black tie", en: "Black tie" },
    time: "19:30",
  },
  {
    id: "t-jubilee-classic",
    occasion: "jubilee",
    style: "classic",
    name: { ru: "Классика", en: "Classic" },
    heading: { ru: "Юбилей", en: "Anniversary" },
    names: { ru: "Гульнара Асановна, 60", en: "Gulnara, 60" },
    message: {
      ru: "Дети и внуки приглашают вас разделить радость юбилея нашей мамы и бабушки.",
      en: "Children and grandchildren invite you to celebrate our mother and grandmother's anniversary.",
    },
    time: "17:00",
  },
  {
    id: "t-jubilee-night",
    occasion: "jubilee",
    style: "night",
    name: { ru: "Вечер", en: "Evening" },
    heading: { ru: "Золотая свадьба", en: "Golden anniversary" },
    names: { ru: "Бакыт и Айнура", en: "Bakyt & Ainura" },
    message: {
      ru: "Пятьдесят лет вместе. Приглашаем отметить этот день с семьёй и друзьями.",
      en: "Fifty years together. Join our family and friends to mark the day.",
    },
    time: "18:00",
  },
  {
    id: "t-corporate-minimal",
    occasion: "corporate",
    style: "minimal",
    name: { ru: "Минимал", en: "Minimal" },
    heading: { ru: "Корпоративный вечер", en: "Company evening" },
    names: { ru: "Итоги года", en: "Year in review" },
    message: {
      ru: "Подводим итоги года вместе: награждение, ужин и живая музыка.",
      en: "Let's wrap up the year together: awards, dinner and live music.",
    },
    dressCode: { ru: "Smart casual", en: "Smart casual" },
    time: "19:00",
  },
  {
    id: "t-wedding-pearl", occasion: "wedding", style: "arch", themeId: "pearl",
    name: { ru: "Жемчужная арка", en: "Pearl Arch" },
    heading: { ru: "День нашей свадьбы", en: "Our wedding day" },
    names: { ru: "Айгерим и Тимур", en: "Aigerim & Timur" },
    message: weddingMessage,
    time: "17:00",
  },
  {
    id: "t-wedding-nikah", occasion: "wedding", style: "ornament", themeId: "jade",
    name: { ru: "Никах · Нефрит", en: "Nikah in Jade" },
    heading: { ru: "Приглашение на никах", en: "Nikah invitation" },
    names: { ru: "Амина и Амир", en: "Amina & Amir" },
    message: { ru: "Будем рады видеть вас на церемонии никаха и разделить этот день с нашей семьёй и друзьями.", en: "Please join our family and friends to celebrate our nikah ceremony." },
    time: "14:00",
  },
  {
    id: "t-kyz-pearl", occasion: "kyzUzatuu", style: "classic", themeId: "pearl",
    name: { ru: "Шёлковая рамка", en: "Silk Frame" },
    heading: { ru: "Кыз узатуу", en: "Kyz uzatuu" },
    names: { ru: "Айгерим", en: "Aigerim" },
    message: { ru: "Приглашаем вас на кыз узатуу нашей дочери. Будем рады провести этот вечер вместе с вами.", en: "Please join us for our daughter’s kyz uzatuu as we celebrate with family and friends." },
    time: "17:30",
  },
  {
    id: "t-kyz-jade", occasion: "kyzUzatuu", style: "arch", themeId: "jade",
    name: { ru: "Нефритовая арка", en: "Jade Arch" },
    heading: { ru: "Проводы невесты", en: "Bride’s farewell" },
    names: { ru: "Назгуль", en: "Nazgul" },
    message: { ru: "Ждём вас на проводах Назгуль, чтобы вместе пожелать ей счастья в новой семье.", en: "Join us as we send Nazgul off with warm wishes for her new family." },
    time: "18:00",
  },
  {
    id: "t-birthday-lilac", occasion: "birthday", style: "arch", themeId: "lilac",
    name: { ru: "Сиреневый праздник", en: "Lilac Party" },
    heading: { ru: "Мой день рождения", en: "My birthday" },
    names: { ru: "София, 7 лет", en: "Sofia turns 7" },
    message: { ru: "Приходите на день рождения Софии. Будут игры, торт и время поиграть вместе!", en: "Come celebrate Sofia’s birthday with games, cake and time to play together!" },
    time: "15:00",
  },
  {
    id: "t-birthday-clay", occasion: "birthday", style: "minimal", themeId: "clay",
    name: { ru: "Терракотовый ужин", en: "Terracotta Dinner" },
    heading: { ru: "Ужин в честь дня рождения", en: "Birthday dinner" },
    names: { ru: "Алия", en: "Aliya" },
    message: { ru: "Буду рада видеть вас за одним столом в честь моего дня рождения.", en: "I’d love to have you around the table to celebrate my birthday." },
    time: "19:00",
  },
  {
    id: "t-jubilee-jade", occasion: "jubilee", style: "classic", themeId: "jade",
    name: { ru: "Нефрит и золото", en: "Jade and Gold" },
    heading: { ru: "Приглашение на юбилей", en: "Milestone celebration" },
    names: { ru: "Бакыт, 60 лет", en: "Bakyt turns 60" },
    message: { ru: "Приглашаем отметить юбилей Бакыта в кругу семьи и друзей.", en: "Please join family and friends to celebrate Bakyt’s 60th birthday." },
    time: "18:00",
  },
  {
    id: "t-jubilee-lilac", occasion: "jubilee", style: "arch", themeId: "lilac",
    name: { ru: "Сиреневая арка", en: "Lilac Arch" },
    heading: { ru: "Серебряная свадьба", en: "Silver anniversary" },
    names: { ru: "Айгуль и Марат", en: "Aigul & Marat" },
    message: { ru: "Отмечаем 25 лет вместе. Будем рады провести этот день с людьми, которые были рядом все эти годы.", en: "We’re celebrating 25 years together and would love to share the day with you." },
    time: "17:00",
  },
  {
    id: "t-sunnot-sky", occasion: "sunnot", style: "arch", themeId: "sky",
    name: { ru: "Голубая арка", en: "Sky Arch" },
    heading: { ru: "Сүннөт той", en: "Sunnot toi" },
    names: { ru: "Эмир", en: "Emir" },
    message: { ru: "Приходите на сүннөт той нашего сына. Будем рады разделить этот семейный праздник с вами.", en: "Please join us for our son’s sunnot toi and celebrate with our family." },
    time: "13:00",
  },
  {
    id: "t-sunnot-clay", occasion: "sunnot", style: "ornament", themeId: "clay",
    name: { ru: "Тёплый орнамент", en: "Terracotta Ornament" },
    heading: { ru: "Семейный той", en: "Family celebration" },
    names: { ru: "Алихан", en: "Alikhan" },
    message: { ru: "Ждём родных и друзей на сүннөт тое Алихана. Соберёмся за дасторконом, чтобы поздравить его вместе.", en: "We invite family and friends to share a meal and celebrate Alikhan’s sunnot toi with us." },
    time: "14:00",
  },
  {
    id: "t-corporate-night", occasion: "corporate", style: "classic", themeId: "night",
    name: { ru: "Полночь", en: "Midnight" },
    heading: { ru: "Торжественный вечер", en: "Gala evening" },
    names: { ru: "Вечер награждения", en: "Awards night" },
    message: { ru: "Вручим награды коллегам, которые отличились в этом году, и отметим итоги за праздничным ужином.", en: "Join us for dinner as we recognise the colleagues behind this year’s achievements." },
    dressCode: { ru: "Вечерний", en: "Evening wear" },
    time: "19:00",
  },
  {
    id: "t-corporate-sky", occasion: "corporate", style: "minimal", themeId: "sky",
    name: { ru: "Деловое утро", en: "Business Morning" },
    heading: { ru: "Приглашение на встречу", en: "Meeting invitation" },
    names: { ru: "Деловой завтрак", en: "Business breakfast" },
    message: { ru: "Встретимся за завтраком, познакомимся и обсудим планы на следующий год.", en: "Meet us over breakfast to get acquainted and discuss plans for the coming year." },
    time: "09:30",
  },
];

export function templateById(id: string | undefined) {
  return INVITATION_TEMPLATES.find((t) => t.id === id);
}

/** Fields for a new invitation started from a template (or blank), in the given locale */
export function draftFromTemplate(
  tpl: InvitationTemplate | undefined,
  locale: "ru" | "en",
  event?: { id: string; date: string },
): Omit<Invitation, "id" | "ownerId" | "rsvps" | "guests" | "views" | "createdAt" | "updatedAt"> {
  const pick = (x: LText | undefined) => (x ? x[locale] : "");
  const fields = {
    eventId: event?.id,
    templateId: tpl?.id,
    style: tpl?.style ?? "classic",
    occasion: tpl?.occasion ?? "wedding",
    heading: pick(tpl?.heading),
    names: pick(tpl?.names),
    message: pick(tpl?.message),
    dressCode: pick(tpl?.dressCode) || undefined,
    date: event?.date ?? "",
    time: tpl?.time ?? "18:00",
    venue: "",
    address: "",
    photo: tpl?.photo ?? (tpl?.style === "photo" ? INVITATION_PHOTOS[0] : undefined),
  };
  const design = designFromLegacy({ ...fields, contact: undefined });
  if (tpl?.themeId) design.theme = { ...themeById(tpl.themeId) };
  return { ...fields, design };
}

/** Photos offered for the "photo" style */
export const INVITATION_PHOTOS = [
  unsplash(PHOTOS.decor[0], 1000, 700),
  unsplash(PHOTOS.decor[1], 1000, 700),
  unsplash(PHOTOS.halls[0], 1000, 700),
  unsplash(PHOTOS.halls[1], 1000, 700),
  unsplash(PHOTOS.decor[2], 1000, 700),
];
