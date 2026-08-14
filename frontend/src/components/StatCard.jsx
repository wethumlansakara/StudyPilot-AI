function StatCard({ label, value, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-foreground-soft">
          {label}
        </p>

        {Icon && (
          <Icon size={18} className="text-indigo-500" />
        )}
      </div>

      <p className="mt-3 text-3xl font-bold text-foreground">
        {value}
      </p>
    </div>
  );
}

export default StatCard;
