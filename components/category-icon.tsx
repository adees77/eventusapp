import {
  Armchair,
  Briefcase,
  Cake,
  Camera,
  Car,
  Flame,
  Flower2,
  Gift,
  Heart,
  Landmark,
  MapPin,
  Mic,
  Music,
  Palette,
  Shirt,
  Sparkle,
  Star,
  Tag,
  Tent,
  Utensils,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { CategoryId, LText } from "@/lib/data/types";

const ICONS_BY_NAME: Record<string, LucideIcon> = {
  car: Car,
  landmark: Landmark,
  armchair: Armchair,
  mic: Mic,
  camera: Camera,
  flower: Flower2,
  music: Music,
  cake: Cake,
  sparkle: Sparkle,
  shirt: Shirt,
  tent: Tent,
  flame: Flame,
  tag: Tag,
  utensils: Utensils,
  gift: Gift,
  heart: Heart,
  star: Star,
  briefcase: Briefcase,
  palette: Palette,
  video: Video,
  "map-pin": MapPin,
};

const ICONS_BY_ID: Record<string, LucideIcon> = {
  cars: Car,
  halls: Landmark,
  furniture: Armchair,
  hosts: Mic,
  photo: Camera,
  decor: Flower2,
  music: Music,
  cakes: Cake,
  beauty: Sparkle,
  attire: Shirt,
  traditional: Tent,
  shows: Flame,
};

export const CATEGORY_ICON_OPTIONS = Object.keys(ICONS_BY_NAME);

/** What each icon shows, for the admin's icon list */
export const CATEGORY_ICON_LABELS: Record<string, LText> = {
  car: { ru: "Машина", en: "Car" },
  landmark: { ru: "Зал", en: "Hall" },
  armchair: { ru: "Кресло", en: "Armchair" },
  mic: { ru: "Микрофон", en: "Microphone" },
  camera: { ru: "Фотоаппарат", en: "Camera" },
  flower: { ru: "Цветок", en: "Flower" },
  music: { ru: "Музыка", en: "Music" },
  cake: { ru: "Торт", en: "Cake" },
  sparkle: { ru: "Блеск", en: "Sparkle" },
  shirt: { ru: "Одежда", en: "Clothes" },
  tent: { ru: "Юрта", en: "Yurt" },
  flame: { ru: "Огонь (шоу)", en: "Fire (show)" },
  tag: { ru: "Метка", en: "Tag" },
  utensils: { ru: "Посуда и еда", en: "Food" },
  gift: { ru: "Подарок", en: "Gift" },
  heart: { ru: "Сердце", en: "Heart" },
  star: { ru: "Звезда", en: "Star" },
  briefcase: { ru: "Портфель", en: "Briefcase" },
  palette: { ru: "Палитра", en: "Palette" },
  video: { ru: "Видео", en: "Video" },
  "map-pin": { ru: "Место", en: "Place" },
};

export function CategoryIcon({ id, icon, className }: { id: CategoryId; icon?: string; className?: string }) {
  const Icon = (icon && ICONS_BY_NAME[icon]) || ICONS_BY_ID[id] || Tag;
  return <Icon className={className} strokeWidth={1.6} />;
}
