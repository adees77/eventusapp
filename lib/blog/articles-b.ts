import { PHOTOS } from "@/lib/data/seed/photos";
import type { BlogArticle } from "./types";

/** Blog articles, part 2: vendors, guests, ideas */
export const ARTICLES_B: BlogArticle[] = [
  {
    slug: "how-to-choose-host",
    category: "vendors",
    cover: PHOTOS.hosts[0],
    date: "2026-11-21",
    minutes: 5,
    title: { ru: "Как выбрать ведущего: 7 вопросов до предоплаты", en: "Choosing a host: 7 questions before the deposit" },
    excerpt: {
      ru: "Ведущий задаёт настроение всего вечера. Что спросить на встрече, чтобы не ошибиться.",
      en: "The host sets the mood for the whole evening. What to ask at the meeting so you don’t get it wrong.",
    },
    sections: [
      {
        title: { ru: "Смотрите живое видео, а не нарезку", en: "Watch live footage, not a showreel" },
        blocks: [
          { p: { ru: "Попросите запись целого вечера или хотя бы 20–30 минут без монтажа. Так видно, как ведущий держит паузы и работает с залом.", en: "Ask for a recording of a whole evening, or at least 20–30 unedited minutes. That shows how the host handles pauses and the room." } },
        ],
      },
      {
        title: { ru: "Что спросить", en: "What to ask" },
        blocks: [
          {
            list: [
              { ru: "На каких языках ведёт — кыргызский, русский, оба?", en: "Which languages do you host in — Kyrgyz, Russian, both?" },
              { ru: "Сколько часов входит в цену и сколько стоит переработка?", en: "How many hours are included and what does overtime cost?" },
              { ru: "Свой ли диджей и звук или нужно искать отдельно?", en: "Do you bring your own DJ and sound, or do we hire them separately?" },
              { ru: "Как проходит встреча перед свадьбой и сбор информации о семье?", en: "How does the pre-wedding meeting and gathering family details work?" },
              { ru: "Какие конкурсы проводите — и можно ли без них?", en: "What games do you run — and can we skip them?" },
              { ru: "Кто заменит, если вы заболеете?", en: "Who replaces you if you fall ill?" },
              { ru: "Что будет с предоплатой при переносе даты?", en: "What happens to the deposit if we move the date?" },
            ],
          },
        ],
      },
      {
        title: { ru: "Главный признак", en: "The main sign" },
        blocks: [
          { tip: { ru: "Хороший ведущий больше спрашивает о вас, чем рассказывает о себе. Если на встрече говорит только он — так будет и на свадьбе.", en: "A good host asks more about you than they talk about themselves. If they do all the talking at the meeting, the wedding will be the same." } },
        ],
      },
    ],
  },
  {
    slug: "choosing-venue",
    category: "vendors",
    cover: PHOTOS.halls[0],
    date: "2026-11-14",
    minutes: 6,
    title: { ru: "Банкетный зал: на что смотреть, кроме красивых фото", en: "Banquet hall: what to check beyond the pretty photos" },
    excerpt: {
      ru: "Вместимость, парковка, звук и пробковый сбор — проверяем зал до того, как подписать договор.",
      en: "Capacity, parking, sound and corkage — check the venue before you sign.",
    },
    sections: [
      {
        title: { ru: "Вместимость честная и «по договору»", en: "Real capacity vs “on paper”" },
        blocks: [
          { p: { ru: "Зал на 300 человек с танцполом и сценой часто вмещает 250. Попросите показать схему рассадки именно на ваше число гостей.", en: "A hall “for 300” with a dance floor and stage often seats 250. Ask to see a seating plan for your exact guest count." } },
        ],
      },
      {
        title: { ru: "Чек-лист осмотра", en: "Viewing checklist" },
        blocks: [
          {
            list: [
              { ru: "Парковка: сколько машин и есть ли место для кортежа", en: "Parking: how many cars, and room for the wedding cars" },
              { ru: "Звук и свет: свои или нужно привозить", en: "Sound and lighting: in-house or bring your own" },
              { ru: "Кондиционеры — летом это критично", en: "Air conditioning — crucial in summer" },
              { ru: "Комната для невесты и место для фотозоны", en: "A bride’s room and space for a photo zone" },
              { ru: "Можно ли свои напитки, фрукты, торт", en: "Can you bring your own drinks, fruit, cake" },
              { ru: "До которого часа можно гулять", en: "How late the party can go" },
            ],
          },
        ],
      },
      {
        title: { ru: "Приезжайте в день чужого тоя", en: "Visit during someone else’s toy" },
        blocks: [
          { tip: { ru: "Попросите менеджера пустить вас на пять минут во время другого праздника: сразу видно, как работают официанты и как звучит зал, когда он полный.", en: "Ask the manager to let you in for five minutes during another celebration: you’ll see how the waiters work and how the room sounds when full." } },
        ],
      },
    ],
  },
  {
    slug: "photographer-videographer",
    category: "vendors",
    cover: PHOTOS.photo[0],
    date: "2026-11-04",
    minutes: 4,
    title: { ru: "Фотограф и видеограф: как договориться, чтобы не разочароваться", en: "Photographer and videographer: agreeing so you won’t be disappointed" },
    excerpt: {
      ru: "Сроки готовности, число кадров, исходники и тайминг — что зафиксировать заранее.",
      en: "Turnaround, number of photos, raw files and timing — what to agree in advance.",
    },
    sections: [
      {
        title: { ru: "Что зафиксировать", en: "What to put in writing" },
        blocks: [
          {
            list: [
              { ru: "Сколько часов съёмки и с какого момента — сборы, выкуп, только банкет", en: "How many hours, starting when — getting ready, the ransom, banquet only" },
              { ru: "Сколько обработанных кадров и когда их отдадут", en: "How many edited photos and when you get them" },
              { ru: "Будет ли превью через пару дней", en: "Whether there’s a preview in a couple of days" },
              { ru: "Длительность фильма и клипа для соцсетей", en: "Length of the film and the social-media clip" },
            ],
          },
        ],
      },
      {
        title: { ru: "Фото и видео — одна команда", en: "Photo and video — one team" },
        blocks: [
          { p: { ru: "Если фотограф и видеограф привыкли работать вместе, они не попадают друг другу в кадр и делят прогулку без споров. Спросите, с кем фотограф обычно снимает.", en: "When the photographer and videographer are used to working together, they stay out of each other’s shots and share the photo walk without arguing. Ask who the photographer usually works with." } },
          { tip: { ru: "Составьте список семейных фото: кто с кем должен сфотографироваться. Дайте его фотографу и одному из родственников.", en: "Make a list of family shots: who needs a photo with whom. Give it to the photographer and one relative." } },
        ],
      },
    ],
  },
  {
    slug: "guest-list-invitations",
    category: "guests",
    cover: PHOTOS.tables[2],
    date: "2026-10-30",
    minutes: 4,
    title: { ru: "Список гостей и приглашения: как собрать ответы без обзвона", en: "Guest list and invitations: getting replies without phoning everyone" },
    excerpt: {
      ru: "Когда рассылать приглашения, как считать гостей и почему онлайн-приглашение экономит неделю звонков.",
      en: "When to send invitations, how to count guests and why an online invitation saves a week of calls.",
    },
    sections: [
      {
        title: { ru: "Когда рассылать", en: "When to send" },
        blocks: [
          { p: { ru: "За 1,5–2 месяца — гостям из других городов и стран, за 3–4 недели — остальным. Попросите ответить до конкретной даты: залу нужно точное число за неделю.", en: "6–8 weeks ahead for guests from other cities and countries, 3–4 weeks for everyone else. Ask for a reply by a set date: the venue needs the exact count a week ahead." } },
        ],
      },
      {
        title: { ru: "Как считать", en: "How to count" },
        blocks: [
          {
            list: [
              { ru: "Отдельно отмечайте детей — им нужны места и меню", en: "Mark children separately — they need seats and a menu" },
              { ru: "Закладывайте 5–10% тех, кто не придёт без предупреждения", en: "Allow for 5–10% no-shows" },
              { ru: "Ведите один общий список, а не три у разных родственников", en: "Keep one shared list, not three with different relatives" },
            ],
          },
        ],
      },
      {
        title: { ru: "Онлайн-приглашение", en: "Online invitation" },
        blocks: [
          { tip: { ru: "В EVENTUS AI можно сделать приглашение со своим дизайном и ссылкой: гости отвечают в один клик, а вы видите, сколько придёт.", en: "In EVENTUS AI you can make an invitation with your own design and link: guests reply in one tap and you see how many are coming." } },
        ],
      },
    ],
  },
  {
    slug: "wedding-trends-2027",
    category: "ideas",
    cover: PHOTOS.decor[2],
    date: "2026-10-20",
    minutes: 4,
    title: { ru: "Тренды тоев 2027: что будет модно в новом сезоне", en: "Toy trends 2027: what’s in for the new season" },
    excerpt: {
      ru: "Национальные мотивы в декоре, живая музыка вместо фонограммы и камерные дневные праздники.",
      en: "National motifs in decor, live music instead of backing tracks and intimate daytime celebrations.",
    },
    sections: [
      {
        title: { ru: "Национальное — по-новому", en: "National, reimagined" },
        blocks: [
          { p: { ru: "Шырдаки, войлок и орнаменты переходят из «уголка традиций» в основной декор: скатерти, таблички рассадки, оформление сцены.", en: "Shyrdaks, felt and ornaments move from a “tradition corner” into the main decor: tablecloths, seating cards, the stage." } },
        ],
      },
      {
        title: { ru: "Что ещё", en: "What else" },
        blocks: [
          {
            list: [
              { ru: "Живая музыка: комуз, струнный квартет, кавер-группа", en: "Live music: komuz, a string quartet, a cover band" },
              { ru: "Меньше конкурсов, больше времени на общение", en: "Fewer games, more time to talk" },
              { ru: "Дневные праздники на 50–80 гостей", en: "Daytime celebrations for 50–80 guests" },
              { ru: "Видео-приглашения и онлайн-ответы гостей", en: "Video invitations and online RSVPs" },
            ],
          },
          { tip: { ru: "Тренды — это подсказка, а не правило. Лучше всего смотрится то, что похоже на вашу семью.", en: "Trends are a hint, not a rule. What looks best is what feels like your family." } },
        ],
      },
    ],
  },
];
