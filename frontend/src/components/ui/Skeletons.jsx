import "./statTiles.css";

// What a page looks like while it loads: the same places the content will
// fill, so nothing jumps when it arrives. The blocks are decoration; the
// label is what a screen reader gets.

export function Loading({ label = "Loading", className = "", children }) {
  return (
    <div aria-busy="true" className={className}>
      <p role="status" className="sr-only">{label}</p>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function times(count, render) {
  return Array.from({ length: count }, (_, index) => render(index));
}

export function Bone({ className = "" }) {
  return <span className={`skeleton block max-w-full ${className}`} />;
}

function TwoLines({ className = "" }) {
  return (
    <span className={`block min-w-0 flex-1 space-y-2.5 ${className}`}>
      <Bone className="h-5 w-56" />
      <Bone className="h-3.5 w-36" />
    </span>
  );
}

// Open rows. `lead` is the size of what each row starts with, and
// `buttons` how many it ends with.
export function RowsSkeleton({ rows = 3, lead, buttons = 1, className = "" }) {
  return (
    <div className={`open-list ${className}`}>
      {times(rows, (row) => (
        <div key={row} className="flex flex-col gap-4 py-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            {lead && <Bone className={`shrink-0 ${lead}`} />}
            <TwoLines />
          </div>
          {buttons > 0 && (
            <div className="flex gap-2">
              {times(buttons, (button) => (
                <Bone key={button} className="h-11 w-28 max-md:flex-1" />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function TilesSkeleton({ count = 4 }) {
  return (
    <div className={`metrics metrics-${count}`}>
      {times(count, (tile) => (
        <div key={tile}>
          <Bone className="h-4 w-24" />
          <Bone className="mt-4 h-9 w-16" />
          <Bone className="mt-3 h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

// The five steps, as LearningPath draws them
function PathSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:justify-between md:py-3">
      {times(5, (step) => (
        <div key={step} className={`flex items-center gap-5 md:w-28 md:flex-col md:gap-3 ${step % 2 ? "md:mt-12" : ""}`}>
          <Bone className="h-18 w-18 shrink-0 rounded-full" />
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

// A subject's page: the tabs, then whichever one is open
export function WorkspaceSkeleton({ tab }) {
  return (
    <>
      <div className="dock flex gap-1 overflow-hidden rounded-2xl border p-1.5">
        {times(6, (item) => (
          <Bone key={item} className="h-11 w-28 shrink-0 grow rounded-xl" />
        ))}
      </div>

      <div className="pt-6 sm:pt-8">
        {tab === "path" ? (
          <>
            <div className="sm:px-4">
              <PathSkeleton />
            </div>
            <div className="mt-10 border-y border-hairline py-8">
              <TwoLines />
            </div>
          </>
        ) : (
          <>
            <Bone className="h-7 w-44" />
            <Bone className="mt-3 h-4 w-96" />
            <div className="mt-5 flex flex-col gap-4 lg:flex-row">
              <Bone className="h-12 flex-1" />
              <Bone className="h-12 w-44" />
            </div>
            <RowsSkeleton className="mt-8" />
          </>
        )}
      </div>
    </>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-12 lg:space-y-16">
      <div className="grid grid-cols-2 border-y border-hairline lg:grid-cols-4">
        {times(4, (action) => (
          <div key={action} className="flex flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center lg:py-6">
            <Bone className="h-10 w-10 shrink-0 rounded-full" />
            <TwoLines className="w-full" />
          </div>
        ))}
      </div>
      <div>
        <Bone className="h-7 w-40" />
        <div className="open-list mt-5">
          {times(3, (subject) => (
            <div key={subject} className="flex items-center gap-5 py-5">
              <Bone className="h-15 w-15 shrink-0 rounded-full" />
              <TwoLines />
              <Bone className="h-2.5 w-40 rounded-full max-md:hidden" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProgressSkeleton() {
  return (
    <div className="space-y-12">
      <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-12">
        <div className="border-y border-hairline py-7 lg:order-last lg:col-span-4">
          <TwoLines />
          <Bone className="mt-6 h-14 rounded-2xl" />
        </div>
        <div className="lg:col-span-8">
          <Bone className="h-7 w-40" />
          <div className="mt-6 grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {times(4, (item) => (
              <div key={item} className="border-t border-hairline py-6">
                <div className="flex items-center gap-4">
                  <Bone className="h-16 w-16 shrink-0 rounded-full" />
                  <TwoLines />
                </div>
                <Bone className="mt-4 h-11 w-40 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <TilesSkeleton />
    </div>
  );
}

export function QuizSkeleton() {
  return (
    <>
      <div className="flex justify-between">
        <Bone className="h-5 w-32" />
        <Bone className="h-5 w-24" />
      </div>
      <Bone className="mt-3 h-3 rounded-full" />
      <div className="mt-4 flex gap-1.5">
        {times(5, (number) => (
          <Bone key={number} className="h-11 w-11" />
        ))}
      </div>
      <div className="mt-8">
        <Bone className="h-4 w-40" />
        <Bone className="mt-5 h-8 w-5/6" />
        <div className="mt-8 space-y-3">
          {times(4, (option) => (
            <Bone key={option} className="h-19 rounded-2xl" />
          ))}
        </div>
      </div>
    </>
  );
}

export function DeckSkeleton() {
  return (
    <>
      <Bone className="h-6 w-32" />
      <Bone className="mt-4 h-2.5 rounded-full" />
      <div className="mx-auto mt-8 flex h-80 max-w-2xl flex-col items-center justify-center rounded-[1.75rem] border-2 border-border bg-surface p-9">
        <Bone className="h-7 w-4/5" />
        <Bone className="mt-3 h-7 w-1/2" />
      </div>
      <div className="mx-auto mt-8 grid max-w-2xl grid-cols-2 gap-3">
        <Bone className="h-14 rounded-2xl" />
        <Bone className="h-14 rounded-2xl" />
      </div>
    </>
  );
}

export function TutorSkeleton() {
  return (
    <div className="ai-tutor-grid grid grid-cols-1 gap-3 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <div className="ai-tutor-sidebar space-y-3 border-r border-hairline pr-6 pt-4 max-lg:hidden">
        <Bone className="mb-5 h-6 w-28" />
        {times(5, (row) => (
          <Bone key={row} className="h-11" />
        ))}
      </div>
      <Bone className="h-12 lg:hidden" />
      <div className="flex h-[32rem] flex-col items-center p-5">
        <Bone className="mt-auto h-9 w-72" />
        <Bone className="mt-4 h-4 w-56" />
        <div className="mb-auto mt-8 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
          {times(4, (idea) => (
            <Bone key={idea} className="h-16 max-sm:last:hidden" />
          ))}
        </div>
        <Bone className="h-14 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function SavedSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row">
        <Bone className="h-12 flex-1" />
        <Bone className="h-12 w-64" />
      </div>
      <div className="open-list mt-8">
        {times(4, (item) => (
          <div key={item} className="py-6">
            <Bone className="h-6 w-4/5" />
            <Bone className="mt-4 h-4 w-56" />
          </div>
        ))}
      </div>
    </>
  );
}
