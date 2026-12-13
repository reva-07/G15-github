import { useEffect, useState, useCallback, useMemo } from "react";
import { ThemeContext } from "./ThemeContext";

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("gdocs_theme") || "system";
  });

  const [resolvedTheme, setResolvedTheme] = useState("light");

  useEffect(() => {
    function applyTheme() {
      let activeTheme = theme;
      if (theme === "system") {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        activeTheme = prefersDark ? "dark" : "light";
      }

      setResolvedTheme(activeTheme);
      document.documentElement.setAttribute("data-theme", activeTheme);
      document.documentElement.style.colorScheme = activeTheme;
      localStorage.setItem("gdocs_theme", theme);
    }

    applyTheme();

    // Listen to OS system theme changes if set to "system"
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (theme === "system") {
        applyTheme();
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "light" ? "dark" : prev === "dark" ? "system" : "light"));
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, resolvedTheme, toggleTheme }),
    [theme, resolvedTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export default ThemeProvider;
