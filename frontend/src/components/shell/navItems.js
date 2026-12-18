import { BarChart3, Bookmark, BookOpen, Bot, FileText, House } from "lucide-react";

export const NAV_ITEMS = [
  { label: "Home", path: "/dashboard", icon: House, tab: true },
  { label: "Subjects", path: "/subjects", icon: BookOpen, tab: true },
  { label: "AI tutor", path: "/ai-assistant", icon: Bot, tab: true },
  { label: "Materials", path: "/materials", icon: FileText, tab: true },
  { label: "Progress", path: "/progress", icon: BarChart3, tab: true },
  { label: "Saved", path: "/saved-questions", icon: Bookmark },
];
