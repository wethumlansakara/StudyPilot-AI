function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface/50 px-6 py-16 text-center">

      {Icon && (
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600/10 text-indigo-500">
          <Icon size={26} />
        </div>
      )}

      <h3 className="mt-5 text-xl font-semibold text-foreground">
        {title}
      </h3>

      {description && (
        <p className="mx-auto mt-2 max-w-md text-sm text-foreground-soft">
          {description}
        </p>
      )}

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
        >
          {actionLabel}
        </button>
      )}

    </div>
  );
}

export default EmptyState;
