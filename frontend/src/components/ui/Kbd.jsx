import "./buttons.css";

// Small 3D keycap used for keyboard-shortcut hints.
function Kbd({ children, className = "" }) {
  return (
    <kbd
      className={`inline-flex h-6 min-w-6 items-center justify-center keycap rounded-md px-1.5 font-sans text-[11px] font-semibold text-foreground-soft ${className}`}
    >
      {children}
    </kbd>
  );
}

export default Kbd;
