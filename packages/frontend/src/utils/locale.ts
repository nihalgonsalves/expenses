export const DEFAULT_LOCALE = "en-US";

export const getUserLanguage = () => {
  const locale =
    globalThis.navigator.languages[0] || navigator.language || DEFAULT_LOCALE;

  try {
    // https://github.com/microsoft/playwright/issues/34046
    // https://github.com/adobe/react-spectrum/issues/7457
    Intl.DateTimeFormat.supportedLocalesOf(locale);
    return locale;
  } catch {
    return DEFAULT_LOCALE;
  }
};
