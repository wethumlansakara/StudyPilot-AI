import { usePageTitle } from "../lib/usePageTitle";

// Compact heading at the top of a page. `badge` sits beside the title and
// `children` underneath. The browser tab gets the same title, or `tabTitle`.
// Inside subjectStyle() the glow behind it has the subject's colour.
function PageHeader({ title, tabTitle = title, description, badge, actions, children, width = "max-w-6xl" }) {
  usePageTitle(tabTitle);

  return (
    <header className={`mx-auto px-4 pt-7 sm:px-8 lg:pt-10 ${width}`}>
      <div aria-hidden="true" className="page-glow" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-4 sm:gap-5">
          {badge}
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-extrabold leading-tight sm:text-4xl">{title}</h1>
            {description && (
              <p className="mt-1.5 max-w-2xl text-foreground-soft sm:text-lg">{description}</p>
            )}
          </div>
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>

      {children}
    </header>
  );
}

export default PageHeader;
