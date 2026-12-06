import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translate } from '../lib/i18n.js';

const THEME_STORAGE_KEY = 'gamevault-theme';
const FONT_SIZE_STORAGE_KEY = 'gamevault-font-size';
const READING_WIDTH_STORAGE_KEY = 'gamevault-reading-width';
const LANGUAGE_STORAGE_KEY = 'gamevault-language';
const SIDEBAR_STORAGE_KEY = 'gamevault-sidebar-open';

const VALID_THEMES = ['light', 'dark'];
const VALID_FONT_SIZES = ['small', 'standard', 'large'];
const VALID_READING_WIDTHS = ['standard', 'wide'];
const VALID_LANGUAGES = ['en', 'vi'];

const PreferencesContext = createContext(null);

function readPreference(storageKey, validValues, fallback) {
  try {
    const saved = localStorage.getItem(storageKey);
    return validValues.includes(saved) ? saved : fallback;
  } catch {
    return fallback;
  }
}

function writePreference(storageKey, value) {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    return;
  }
}

function readSidebarPreference() {
  if (typeof window !== 'undefined' && window.innerWidth <= 768) {
    return false;
  }
  try {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function PreferencesProvider({ children }) {
  const [theme, setThemeState] = useState(() =>
    readPreference(THEME_STORAGE_KEY, VALID_THEMES, 'dark')
  );
  const [fontSize, setFontSizeState] = useState(() =>
    readPreference(FONT_SIZE_STORAGE_KEY, VALID_FONT_SIZES, 'standard')
  );
  const [readingWidth, setReadingWidthState] = useState(() =>
    readPreference(READING_WIDTH_STORAGE_KEY, VALID_READING_WIDTHS, 'standard')
  );
  const [language, setLanguageState] = useState(() =>
    readPreference(LANGUAGE_STORAGE_KEY, VALID_LANGUAGES, 'en')
  );
  const [sidebarOpen, setSidebarOpenState] = useState(() => readSidebarPreference());
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  const setSidebarOpen = useCallback((nextValue) => {
    setSidebarOpenState((prev) =>
      typeof nextValue === 'function' ? Boolean(nextValue(prev)) : Boolean(nextValue)
    );
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpenState((prev) => !prev);
  }, []);

  const openAiDrawer = useCallback(() => {
    setAiDrawerOpen(true);
  }, []);

  const closeAiDrawer = useCallback(() => {
    setAiDrawerOpen(false);
  }, []);

  const setTheme = useCallback((nextTheme) => {
    if (VALID_THEMES.includes(nextTheme)) {
      setThemeState(nextTheme);
    }
  }, []);

  const setFontSize = useCallback((nextFontSize) => {
    if (VALID_FONT_SIZES.includes(nextFontSize)) {
      setFontSizeState(nextFontSize);
    }
  }, []);

  const setReadingWidth = useCallback((nextWidth) => {
    if (VALID_READING_WIDTHS.includes(nextWidth)) {
      setReadingWidthState(nextWidth);
    }
  }, []);

  const setLanguage = useCallback((nextLanguage) => {
    if (VALID_LANGUAGES.includes(nextLanguage)) {
      setLanguageState(nextLanguage);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    writePreference(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
    writePreference(FONT_SIZE_STORAGE_KEY, fontSize);
  }, [fontSize]);

  useEffect(() => {
    document.documentElement.dataset.width = readingWidth;
    writePreference(READING_WIDTH_STORAGE_KEY, readingWidth);
  }, [readingWidth]);

  useEffect(() => {
    document.documentElement.lang = language;
    writePreference(LANGUAGE_STORAGE_KEY, language);
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia('(max-width: 768px)');
    function handleViewportChange(event) {
      if (event.matches) {
        setSidebarOpenState(false);
      }
    }
    mediaQuery.addEventListener('change', handleViewportChange);
    return () => {
      mediaQuery.removeEventListener('change', handleViewportChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.sidebar = sidebarOpen ? 'open' : 'collapsed';
    if (typeof window === 'undefined' || window.innerWidth > 768) {
      writePreference(SIDEBAR_STORAGE_KEY, String(sidebarOpen));
    }
  }, [sidebarOpen]);

  const t = useCallback((key, vars) => translate(language, key, vars), [language]);

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        setTheme,
        fontSize,
        setFontSize,
        readingWidth,
        setReadingWidth,
        language,
        setLanguage,
        sidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        aiDrawerOpen,
        openAiDrawer,
        closeAiDrawer,
        t,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
