"use client";

import { LOCALES, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const names = { ru: "Русский", ky: "Кыргызча", uz: "O‘zbekcha", en: "English" };

export function LanguagePicker() {
  const { t, locale, setLocale } = useI18n();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm text-text-secondary">{t("signup.language")}</legend>
      <div className="flex flex-wrap gap-2">
        {LOCALES.map((language) => (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={locale === language}
            onClick={() => setLocale(language)}
            className={cn(
              "min-h-10 rounded-full border px-3.5 text-sm transition-colors",
              locale === language ? "border-ink bg-ink text-white" : "border-border hover:bg-muted",
            )}
          >
            {names[language]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
