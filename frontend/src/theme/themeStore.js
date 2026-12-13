import { createContext } from "react";

// Kept out of ThemeContext.jsx so that file only exports a
// component, which React Fast Refresh needs to hot-reload it.
export const ThemeContext = createContext(null);
