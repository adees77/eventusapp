import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Блог",
  description: "Чек-листы, традиции, бюджеты и советы по выбору исполнителей для свадеб, тоев и праздников в Бишкеке.",
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
