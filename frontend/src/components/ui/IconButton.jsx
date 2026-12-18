const TONES = {
  plain: "hover:bg-foreground/7 hover:text-foreground",
  danger: "hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-400",
};

// Round button that is only an icon. `label` is its name and tooltip.
function IconButton({ icon: Icon, label, tone = "plain", size = 18, className = "", ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${TONES[tone]} ${className}`}
      {...rest}
    >
      <Icon size={size} />
    </button>
  );
}

export default IconButton;
