import TactileButton from "./ui/TactileButton";

function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-border px-6 py-12 text-center sm:py-14">
      {Icon && (
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-marker text-ink shadow-[0_5px_0_var(--color-marker-edge)]">
          <Icon size={30} strokeWidth={1.9} />
        </span>
      )}

      <h3 className="mt-6 text-2xl font-bold">{title}</h3>
      {description && <p className="mt-2 max-w-md text-pretty text-foreground-soft">{description}</p>}

      {actionLabel && onAction && (
        <TactileButton onClick={onAction} className="mt-6">
          {actionLabel}
        </TactileButton>
      )}
    </div>
  );
}

export default EmptyState;
