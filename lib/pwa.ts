export const APP_ICON_PATH = "/icons";
export const APP_ICON_VERSION = "2";
export const appIcon = (file: string) => `${APP_ICON_PATH}/${file}?v=${APP_ICON_VERSION}`;

export function isInstalledApp() {
  return typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
}
