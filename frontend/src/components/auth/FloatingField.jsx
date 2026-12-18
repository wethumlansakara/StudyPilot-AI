import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// Input for the glass card. The label sits in the field and floats up
// when there's something in it. Password fields get a show/hide button.
function FloatingField({ id, label, icon: Icon, type = "text", ...inputProps }) {
  const [revealed, setRevealed] = useState(false);

  const isPassword = type === "password";
  const ToggleIcon = revealed ? EyeOff : Eye;

  return (
    <div className="float-field">
      <input
        id={id}
        type={isPassword && revealed ? "text" : type}
        data-password={isPassword || undefined}
        {...inputProps}
      />
      <label htmlFor={id}>{label}</label>
      <Icon size={18} className="float-field-icon" />

      {isPassword && (
        <button
          type="button"
          onClick={() => setRevealed((current) => !current)}
          aria-label={revealed ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
        >
          <ToggleIcon size={18} />
        </button>
      )}
    </div>
  );
}

export default FloatingField;
