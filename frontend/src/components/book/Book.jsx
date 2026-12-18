import { m, useTransform } from "framer-motion";
import { Compass } from "lucide-react";

import "./book.css";

// A hardcover textbook that `progress` (0 to 1) opens and leafs through.
// It's a picture: the words beside it say the same things.

const OPENING = [0.04, 0.2];
const FIRST_TURN = [0.44, 0.54];
const SECOND_TURN = [0.7, 0.8];

function Print({ widths, className = "mt-[1.2em]" }) {
  return (
    <div className={`space-y-[0.75em] ${className}`}>
      {widths.map((width, index) => (
        <div key={index} className="book-print" style={{ width: `${width}%` }} />
      ))}
    </div>
  );
}

function Page({ side, number, children }) {
  return (
    <div className={`book-page book-page-${side}`}>
      {children}
      <span className={`absolute bottom-[1.6em] text-[0.8em] text-(--print-soft) ${side === "left" ? "left-[2.75em]" : "right-[2.75em]"}`}>
        {number}
      </span>
    </div>
  );
}

function Heading({ children }) {
  return <p className="font-display text-[1.65em] font-bold leading-[1.1]">{children}</p>;
}

/* ---------- The pages, in reading order ---------- */

function LecturePage() {
  return (
    <Page side="left" number="8">
      <p className="text-[0.8em] text-(--print-soft)">Lecture_05.pdf</p>
      <div className="mt-[0.8em]">
        <Heading>How cells make energy</Heading>
      </div>
      <Print widths={[100, 94, 98, 62]} />
      <div className="mt-[1.6em] flex h-[6.5em] items-center justify-center gap-[0.9em] rounded-[0.6em] bg-(--paper-shade) text-[0.95em] font-semibold">
        <span>Glucose</span>
        <span>→</span>
        <span>ATP</span>
      </div>
      <Print widths={[96, 100, 45]} className="mt-[1.6em]" />
    </Page>
  );
}

function StagesPage() {
  return (
    <Page side="right" number="9">
      <Heading>Three stages</Heading>
      {["Glycolysis", "Krebs cycle", "Electron transport"].map((stage, index) => (
        <div key={stage} className="mt-[1.5em]">
          <p className="font-semibold">{index + 1}. {stage}</p>
          <Print widths={[100, index === 1 ? 70 : 84]} className="mt-[0.7em]" />
        </div>
      ))}
    </Page>
  );
}

function DiagramPage() {
  return (
    <Page side="left" number="10">
      <Heading>The electron chain</Heading>
      <Print widths={[100, 92, 70]} />
      <div className="mt-[1.8em] flex items-end justify-between rounded-[0.6em] bg-(--paper-shade) p-[1.1em]">
        {["I", "II", "III", "IV"].map((step, index) => (
          <span
            key={step}
            className="flex w-[2.9em] items-center justify-center rounded-[0.5em] bg-primary font-display font-bold text-white"
            style={{ height: `${6 - index}em` }}
          >
            {step}
          </span>
        ))}
      </div>
      <Print widths={[100, 88, 95, 50]} className="mt-[1.8em]" />
    </Page>
  );
}

// The line the tutor quotes is marked on the page as the answer is written
function OxygenPage({ progress }) {
  const scaleX = useTransform(progress, [0.61, 0.66], [0, 1]);
  const opacity = useTransform(progress, [0.61, 0.66], [0, 1]);

  return (
    <Page side="right" number="11">
      <Heading>The role of oxygen</Heading>
      <Print widths={[100, 94, 58]} />
      <p className="relative mt-[1.3em] text-[1.12em] font-semibold leading-[1.4]">
        Oxygen is the final electron acceptor.
        <m.span style={{ scaleX }} className="book-mark" />
        {/* Dark ink over the marker, whatever the colour of the page */}
        <m.span style={{ opacity }} className="absolute inset-0 text-ink">
          Oxygen is the final electron acceptor.
        </m.span>
      </p>
      <Print widths={[97, 100, 90, 96, 40]} />
      <Print widths={[100, 86, 64]} className="mt-[1.8em]" />
    </Page>
  );
}

function RecapPage() {
  return (
    <Page side="left" number="12">
      <Heading>Check yourself</Heading>
      {[92, 78, 96, 70].map((width, index) => (
        <div key={width} className="mt-[1.7em] flex gap-[0.9em]">
          <span className="font-display font-bold text-brand-500">{index + 1}</span>
          <Print widths={[width, width - 30]} className="mt-[0.45em] flex-1" />
        </div>
      ))}
    </Page>
  );
}

function NotesPage() {
  return (
    <Page side="right" number="13">
      <Heading>Before the exam</Heading>
      <Print widths={[100, 92, 97, 60]} />
      <Print widths={[95, 100, 82]} className="mt-[1.8em]" />
      <Print widths={[100, 90, 94, 38]} className="mt-[1.8em]" />
    </Page>
  );
}

function Cover() {
  return (
    <div className="flex h-full flex-col p-[2.6em] pl-[3.4em]">
      <span className="flex h-[3.4em] w-[3.4em] items-center justify-center rounded-full bg-marker text-ink">
        <Compass className="h-[1.9em] w-[1.9em]" strokeWidth={2.4} />
      </span>
      <p className="mt-[2.1em] font-display text-[3.1em] font-extrabold leading-[0.98]">Cell Biology</p>
      <span className="mt-[1.6em] h-[0.3em] w-[4.5em] rounded-full bg-marker" />
      <p className="mt-auto font-display text-[1.25em] font-bold">StudyPilot</p>
    </div>
  );
}

/* ---------- Turning ---------- */

// One leaf with a page on each side. `heights` is how high it lies in the
// pile before and after its turn.
function Leaf({ progress, turn, angle, heights, front, back, cover = false }) {
  const rotateY = useTransform(progress, turn, [0, angle]);
  const z = useTransform(progress, turn, heights);
  const middle = (turn[0] + turn[1]) / 2;
  const shade = useTransform(progress, [turn[0], middle, turn[1]], [0, 1, 0]);
  const face = cover ? "book-face book-cover-face" : "book-face";

  return (
    <m.div style={{ z, rotateY }} className="book-leaf">
      <div className={`${face} ${cover ? "book-cover-front" : ""}`}>
        {front}
        <m.div style={{ opacity: shade }} className="book-shade" />
      </div>
      <div className={`${face} book-face-back ${cover ? "book-cover-inside" : ""}`}>
        {back}
        <m.div style={{ opacity: shade }} className="book-shade" />
      </div>
    </m.div>
  );
}

function Book({ progress }) {
  // Closed, it shows its spine and sits in the middle by itself
  const x = useTransform(progress, OPENING, ["-10.5em", "0em"]);
  const rotateY = useTransform(progress, [0, ...OPENING], [34, 28, -9]);
  const rotateX = useTransform(progress, [0, ...OPENING], [20, 17, 14]);
  const spread = useTransform(progress, OPENING, [0.6, 1]);

  return (
    <>
      <m.div style={{ scaleX: spread }} className="book-shadow" />
      <m.div style={{ x, rotateX, rotateY }} className="book">
        <div className="book-back" />
        <div className="book-spine" />
        <div className="book-side" />
        <div className="book-foot" />

        <div className="book-face">
          <NotesPage />
        </div>
        <Leaf progress={progress} turn={SECOND_TURN} angle={-156} heights={[2, 6]} front={<OxygenPage progress={progress} />} back={<RecapPage />} />
        <Leaf progress={progress} turn={FIRST_TURN} angle={-158} heights={[4, 4]} front={<StagesPage />} back={<DiagramPage />} />
        <Leaf progress={progress} turn={OPENING} angle={-160} heights={[6, 2]} front={<Cover />} back={<LecturePage />} cover />
      </m.div>
    </>
  );
}

export default Book;
