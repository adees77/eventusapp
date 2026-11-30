import { PHOTOS } from "@/lib/data/seed/photos";
import type { BlogArticle } from "./types";

/** Blog articles, part 1: planning, budget, traditions */
export const ARTICLES_A: BlogArticle[] = [
  {
    slug: "wedding-checklist",
    category: "planning",
    cover: PHOTOS.halls[11],
    date: "2026-11-24",
    minutes: 6,
    title: { ru: "Чек-лист свадьбы: что делать за год, полгода и неделю", en: "Wedding checklist: a year, six months and a week out" },
    excerpt: {
      ru: "Пошаговый план подготовки — от выбора даты до последнего звонка ведущему. Распечатайте и вычёркивайте.",
      en: "A step-by-step plan from picking the date to the last call with the host. Print it and tick things off.",
    },
    sections: [
      {
        title: { ru: "За 10–12 месяцев", en: "10–12 months out" },
        blocks: [
          { p: { ru: "Главное на этом этапе — дата, бюджет и зал. Популярные залы Бишкека на летние субботы бронируют почти за год.", en: "The key things now are the date, the budget and the venue. Popular Bishkek halls get booked almost a year ahead for summer Saturdays." } },
          {
            list: [
              { ru: "Договоритесь о дате с семьями обеих сторон", en: "Agree on the date with both families" },
              { ru: "Определите примерное число гостей — от него зависит всё остальное", en: "Estimate the guest count — everything else depends on it" },
              { ru: "Посмотрите 3–5 залов и внесите предоплату за лучший", en: "Visit 3–5 venues and pay a deposit for the best one" },
              { ru: "Заложите в бюджет резерв 10–15%", en: "Keep a 10–15% reserve in the budget" },
            ],
          },
        ],
      },
      {
        title: { ru: "За 6–8 месяцев", en: "6–8 months out" },
        blocks: [
          { p: { ru: "Бронируйте тех, кто работает один и не может быть в двух местах сразу: ведущего, фотографа, видеографа, музыкантов.", en: "Book the people who work alone and can’t be in two places at once: the host, photographer, videographer and musicians." } },
          { tip: { ru: "Прежде чем вносить предоплату, посмотрите полные съёмки и отзывы, а не только лучшие кадры из профиля.", en: "Before paying a deposit, look at full shoots and reviews, not just the best shots in a profile." } },
        ],
      },
      {
        title: { ru: "За 2–3 месяца", en: "2–3 months out" },
        blocks: [
          {
            list: [
              { ru: "Платье и костюм — с запасом времени на подгонку", en: "Dress and suit — with time left for fittings" },
              { ru: "Декор, цветы, торт и кортеж", en: "Decor, flowers, cake and wedding cars" },
              { ru: "Приглашения: разошлите и попросите ответить до определённой даты", en: "Invitations: send them out and ask for an answer by a set date" },
              { ru: "Меню и дегустация в зале", en: "Menu and tasting at the venue" },
            ],
          },
        ],
      },
      {
        title: { ru: "За неделю", en: "One week out" },
        blocks: [
          { p: { ru: "Созвонитесь с каждым исполнителем, сверьте время и адрес. Отдайте одному человеку из близких список телефонов — в день свадьбы звонить будет он, а не вы.", en: "Call every vendor and double-check the time and address. Give one close person the list of phone numbers — on the day they make the calls, not you." } },
          { tip: { ru: "В EVENTUS AI все брони, чаты и оплаты лежат в одном кабинете — список контактов собирается сам.", en: "In EVENTUS AI all bookings, chats and payments sit in one dashboard — the contact list builds itself." } },
        ],
      },
    ],
  },
  {
    slug: "wedding-budget",
    category: "budget",
    cover: PHOTOS.tables[0],
    date: "2026-11-18",
    minutes: 5,
    title: { ru: "Бюджет тоя: как распределить деньги и не выйти за рамки", en: "Toy budget: how to split the money and stay within it" },
    excerpt: {
      ru: "Какую долю отдать залу и банкету, сколько оставить на фото и музыку, и где чаще всего теряются деньги.",
      en: "What share goes to the venue and banquet, how much to keep for photos and music, and where money usually leaks.",
    },
    sections: [
      {
        title: { ru: "Примерная раскладка", en: "A rough split" },
        blocks: [
          { p: { ru: "Пропорции у всех разные, но ориентир такой:", en: "Everyone’s proportions differ, but here is a guide:" } },
          {
            list: [
              { ru: "Зал и банкет — 45–55%", en: "Venue and banquet — 45–55%" },
              { ru: "Фото и видео — 10–12%", en: "Photo and video — 10–12%" },
              { ru: "Ведущий и музыка — 8–10%", en: "Host and music — 8–10%" },
              { ru: "Образы молодожёнов — 8–10%", en: "The couple’s outfits — 8–10%" },
              { ru: "Декор, цветы, торт — 8–10%", en: "Decor, flowers, cake — 8–10%" },
              { ru: "Транспорт, приглашения, мелочи — 5%", en: "Transport, invitations, small things — 5%" },
              { ru: "Резерв — 10%", en: "Reserve — 10%" },
            ],
          },
        ],
      },
      {
        title: { ru: "Где деньги утекают незаметно", en: "Where money slips away" },
        blocks: [
          {
            list: [
              { ru: "Пробковый сбор и обслуживание — уточните, входят ли они в цену за гостя", en: "Corkage and service charges — check whether they are in the per-guest price" },
              { ru: "Переработка ведущего и музыкантов сверх договорённых часов", en: "Overtime for the host and musicians beyond the agreed hours" },
              { ru: "Доставка и монтаж декора", en: "Delivery and set-up of decor" },
              { ru: "Гости «плюс один», о которых узнали в последний момент", en: "Last-minute “plus ones”" },
            ],
          },
        ],
      },
      {
        title: { ru: "Как платить спокойно", en: "How to pay without worry" },
        blocks: [
          { p: { ru: "Фиксируйте всё письменно: что входит в услугу, сколько часов, что будет при отмене. Предоплату лучше вносить так, чтобы деньги дошли исполнителю только после события.", en: "Put everything in writing: what the service includes, how many hours, what happens on cancellation. Pay deposits so the money reaches the vendor only after the event." } },
          { tip: { ru: "Так устроена безопасная сделка EVENTUS AI: оплата хранится у платформы и уходит исполнителю после того, как вы подтвердите, что всё прошло хорошо.", en: "That is how EVENTUS AI safe deals work: the payment is held by the platform and goes to the vendor after you confirm everything went well." } },
        ],
      },
    ],
  },
  {
    slug: "kyz-uzatuu-nikah-toy",
    category: "traditions",
    cover: PHOTOS.traditional[0],
    date: "2026-11-10",
    minutes: 7,
    title: { ru: "Кыз узатуу, никах и той: в каком порядке и как подготовиться", en: "Kyz uzatuu, nikah and toy: the order and how to prepare" },
    excerpt: {
      ru: "Коротко о главных свадебных традициях Кыргызстана и о том, каких исполнителей искать для каждой.",
      en: "A short guide to Kyrgyzstan’s main wedding traditions and which vendors to look for at each step.",
    },
    sections: [
      {
        title: { ru: "Сватовство и куда тушуу", en: "Matchmaking and kuda tushuu" },
        blocks: [
          { p: { ru: "Сначала семьи знакомятся и договариваются. На куда тушуу родня жениха приезжает к семье невесты — это небольшое застолье дома или в кафе, без ведущего и большой программы.", en: "First the families meet and come to an agreement. At kuda tushuu the groom’s relatives visit the bride’s family — a small meal at home or in a café, without a host or a big programme." } },
        ],
      },
      {
        title: { ru: "Кыз узатуу — проводы невесты", en: "Kyz uzatuu — seeing off the bride" },
        blocks: [
          { p: { ru: "Праздник со стороны невесты: её провожают из родительского дома. Часто проходит в зале на 100–300 гостей, с ведущим, музыкой и национальными номерами.", en: "The bride’s side celebrates as she leaves her parents’ home. It often takes place in a hall for 100–300 guests, with a host, music and national performances." } },
          { tip: { ru: "Если кыз узатуу и той идут с разницей в несколько дней, ищите фотографа и ведущего сразу на обе даты — так обычно дешевле.", en: "If kyz uzatuu and the toy are a few days apart, book the photographer and host for both dates at once — it is usually cheaper." } },
        ],
      },
      {
        title: { ru: "Никах", en: "Nikah" },
        blocks: [
          { p: { ru: "Религиозный обряд бракосочетания проводит молдо — дома или в мечети, в узком кругу. Для никаха невеста выбирает закрытое платье и платок; фотограф снимает деликатно, без постановки.", en: "The religious marriage ceremony is led by a moldo — at home or in a mosque, among close family. The bride wears a modest dress and headscarf; the photographer works discreetly, without staging." } },
        ],
      },
      {
        title: { ru: "Той", en: "Toy" },
        blocks: [
          { p: { ru: "Главное торжество со стороны жениха. Здесь нужен весь список: зал, ведущий, музыка, фото и видео, декор, торт, кортеж.", en: "The main celebration on the groom’s side. Here you need the full list: venue, host, music, photo and video, decor, cake and cars." } },
          {
            list: [
              { ru: "Бет ачар — открытие лица невесты", en: "Bet achar — unveiling the bride’s face" },
              { ru: "Благословение старших (бата)", en: "The elders’ blessing (bata)" },
              { ru: "Национальные танцы и комуз", en: "National dances and komuz" },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "beshik-toy-sunnet-toy",
    category: "traditions",
    cover: PHOTOS.decor[0],
    date: "2026-10-28",
    minutes: 5,
    title: { ru: "Бешик той и суннет той: как устроить детский праздник", en: "Beshik toy and sunnet toy: planning a child’s celebration" },
    excerpt: {
      ru: "Чем эти праздники отличаются от свадьбы, сколько гостей звать и каких исполнителей бронировать.",
      en: "How these celebrations differ from a wedding, how many guests to invite and which vendors to book.",
    },
    sections: [
      {
        title: { ru: "Бешик той", en: "Beshik toy" },
        blocks: [
          { p: { ru: "Праздник в честь первой колыбели малыша. Обычно его устраивает семья мамы: дарят бешик, приданое и угощают гостей. Формат камерный — дома или в небольшом зале.", en: "A celebration of the baby’s first cradle. Usually the mother’s family hosts: they bring the beshik and gifts and treat the guests. It is intimate — at home or in a small hall." } },
        ],
      },
      {
        title: { ru: "Суннет той", en: "Sunnet toy" },
        blocks: [
          { p: { ru: "Праздник для мальчика, по масштабу иногда сравнимый со свадьбой. Нужен зал, ведущий, музыка и обязательно программа для детей.", en: "A celebration for a boy, sometimes as big as a wedding. You need a hall, a host, music and, importantly, a programme for children." } },
          {
            list: [
              { ru: "Аниматор или детская зона на время банкета", en: "An entertainer or kids’ area during the banquet" },
              { ru: "Ведущий, который умеет работать и с детьми, и со старшими", en: "A host who works well with children and elders alike" },
              { ru: "Торт и сладкий стол", en: "A cake and dessert table" },
            ],
          },
        ],
      },
      {
        title: { ru: "Как сэкономить", en: "How to save" },
        blocks: [
          { tip: { ru: "Будние дни и дневное время в залах заметно дешевле. Для детского праздника день даже удобнее — малыши не устают к вечеру.", en: "Weekdays and daytime slots at venues are noticeably cheaper. For a child’s party daytime is even better — kids aren’t worn out by evening." } },
        ],
      },
    ],
  },
];
