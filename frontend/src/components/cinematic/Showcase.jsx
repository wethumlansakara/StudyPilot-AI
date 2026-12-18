import { useRef } from "react";
import { m, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Check } from "lucide-react";

// Scroll-driven scene: a lecture PDF stands up, comes apart page by page,
// gives up a one-page summary, and the summary is dealt out as flashcards.
// Everything is driven by `progress`, 0 at the top of the section to 1.

const CALLOUTS = [
  {
    title: "It starts as one long PDF",
    text: "Upload the lecture the way you were given it. Everything that follows is built from its pages.",
    range: [0, 0.01, 0.24, 0.3],
    show: [1, 1, 1, 0],
  },
  {
    title: "The AI takes it apart for you",
    text: "The ideas that matter are pulled out of the pages into one summary you can finish in a sitting.",
    range: [0.32, 0.39, 0.58, 0.64],
    show: [0, 1, 1, 0],
  },
  {
    title: "Then it deals you the cards",
    text: "The key facts become flashcards. Flip one, mark it known, and replay only the ones you missed.",
    range: [0.66, 0.73, 0.99, 1],
    show: [0, 1, 1, 1],
  },
];

const SHEET = "absolute left-1/2 top-1/2 -ml-36 -mt-48 h-96 w-72 rounded-md bg-white text-ink";

const LINES = [
  ["w-full", "w-11/12", "w-full", "w-3/4"],
  ["w-full", "w-5/6", "w-full", "w-2/3"],
];

function PageLines() {
  return LINES.map((group, index) => (
    <div key={index} className="mt-6 space-y-2.5">
      {group.map((width, line) => (
        <div key={line} className={`h-2 rounded-full bg-slate-200 ${width}`} />
      ))}
    </div>
  ));
}

function LectureSheet({ front }) {
  return (
    <div className="p-7">
      <p className="flex justify-between text-[11px] text-slate-500">
        <span>Lecture_05.pdf</span>
        {front && <span>Page 1</span>}
      </p>
      {front ? (
        <p className="mt-5 font-display text-[1.7rem] font-bold leading-tight">The transport layer</p>
      ) : (
        <div className="mt-6 h-16 rounded bg-blue-100" />
      )}
      <PageLines />
    </div>
  );
}

function SummarySheet() {
  return (
    <div className="p-7">
      <p className="font-display text-2xl font-bold leading-tight">In short</p>
      <ul className="mt-5 space-y-4 text-[15px] font-medium leading-snug">
        <li>
          TCP <mark className="bg-marker px-0.5 text-ink">sets up a connection</mark> before sending data.
        </li>
        <li>
          <mark className="bg-marker px-0.5 text-ink">Sequence numbers</mark> put segments back in order.
        </li>
        <li>
          Anything not acknowledged in time is <mark className="bg-marker px-0.5 text-ink">sent again</mark>.
        </li>
      </ul>
    </div>
  );
}

const PAGE_COUNT = 6;

function LecturePage({ progress, index }) {
  // Closed stack, then an exploded view, then out of the way
  const z = useTransform(progress, [0, 0.26, 0.5, 0.7], [-index * 5, -index * 5, 120 - index * 90, -260 - index * 90]);
  const x = useTransform(progress, [0.26, 0.5, 0.7], [0, -20 + index * 10, -60]);
  const opacity = useTransform(progress, [0.56 + index * 0.015, 0.66 + index * 0.015], [1, 0]);

  return (
    <m.div style={{ x, z, opacity }} className={`${SHEET} border border-slate-200`}>
      <LectureSheet front={index === 0} />
    </m.div>
  );
}

function Summary({ progress }) {
  const z = useTransform(progress, [0.3, 0.5, 0.66], [-160, 250, 60]);
  const x = useTransform(progress, [0.3, 0.5, 0.66], [0, 70, 0]);
  const scale = useTransform(progress, [0.58, 0.7], [1, 0.78]);
  const opacity = useTransform(progress, [0.31, 0.38, 0.66, 0.72], [0, 1, 1, 0]);

  return (
    <m.div style={{ x, z, scale, opacity }} className={`${SHEET} shadow-[0_0_70px_rgb(111_157_255/0.55)]`}>
      <SummarySheet />
    </m.div>
  );
}

const CARDS = [
  { x: -175, y: 30, z: -60, rotate: -15, tone: "bg-primary text-white", text: "What does a sequence number do?" },
  { x: 175, y: 30, z: -30, rotate: 15, tone: "bg-brand-300 text-ink", text: "When is a segment sent again?" },
  { x: -88, y: -26, z: 10, rotate: -7, tone: "bg-white text-ink", text: "Why choose UDP over TCP?" },
  { x: 88, y: -26, z: 40, rotate: 7, tone: "bg-night text-white border border-white/25", text: "What is flow control for?" },
];

const CARD =
  "absolute left-1/2 top-1/2 -ml-32 -mt-40 flex h-80 w-64 flex-col items-center justify-center rounded-3xl p-6 text-center font-display text-xl font-bold leading-snug";

function Card({ progress, card, index }) {
  const span = [0.66 + index * 0.02, 0.84 + index * 0.015];
  const x = useTransform(progress, span, [0, card.x]);
  const y = useTransform(progress, span, [0, card.y]);
  const z = useTransform(progress, span, [40, card.z]);
  const rotateZ = useTransform(progress, span, [0, card.rotate]);
  const opacity = useTransform(progress, [0.64, 0.69], [0, 1]);

  return (
    <m.div style={{ x, y, z, rotateZ, opacity }} className={`${CARD} ${card.tone}`}>
      {card.text}
    </m.div>
  );
}

function FlippingCard({ progress }) {
  const z = useTransform(progress, [0.66, 0.84, 0.9, 0.96], [60, 120, 210, 130]);
  const y = useTransform(progress, [0.66, 0.84], [0, 34]);
  const rotateY = useTransform(progress, [0.85, 0.96], [0, 180]);
  // Opacity goes on the faces: on the parent it would flatten the 3D
  const opacity = useTransform(progress, [0.64, 0.69], [0, 1]);

  return (
    <m.div style={{ y, z, rotateY }} className="preserve-3d absolute left-1/2 top-1/2">
      <m.div style={{ opacity }} className={`${CARD} bg-marker text-ink backface-hidden`}>
        What are the three steps of the TCP handshake?
      </m.div>
      <m.div style={{ opacity, rotateY: 180 }} className={`${CARD} bg-marker text-ink backface-hidden`}>
        SYN, then SYN-ACK, then ACK
        <span className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 font-sans text-sm text-white">
          <Check size={16} strokeWidth={3} /> Known
        </span>
      </m.div>
    </m.div>
  );
}

function Scene({ progress }) {
  const rotateX = useTransform(progress, [0, 0.24, 0.5, 0.72, 1], [56, 12, 12, 8, 4]);
  const rotateY = useTransform(progress, [0, 0.24, 0.5, 0.72, 1], [0, -26, -46, -14, 6]);
  const rotateZ = useTransform(progress, [0, 0.24, 0.5], [-34, -3, 0]);
  const scale = useTransform(progress, [0, 0.24, 0.5, 0.72, 1], [0.95, 1.1, 0.86, 0.95, 1]);

  return (
    <div className="showcase-scene scale-58 sm:scale-80 xl:scale-100">
      <m.div style={{ rotateX, rotateY, rotateZ, scale }} className="preserve-3d absolute inset-0">
        {Array.from({ length: PAGE_COUNT }, (_, index) => (
          <LecturePage key={index} progress={progress} index={index} />
        ))}
        <Summary progress={progress} />
        {CARDS.map((card, index) => (
          <Card key={card.text} progress={progress} card={card} index={index} />
        ))}
        <FlippingCard progress={progress} />
      </m.div>
    </div>
  );
}

function Callout({ progress, callout }) {
  const opacity = useTransform(progress, callout.range, callout.show);
  const y = useTransform(opacity, (value) => (1 - value) * 28);

  return (
    <m.div style={{ opacity, y }} className="col-start-1 row-start-1 lg:self-center">
      <h2 className="text-4xl font-bold leading-[1.05] sm:text-5xl xl:text-6xl">{callout.title}</h2>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-brand-300 sm:text-xl">{callout.text}</p>
    </m.div>
  );
}

function ScrollShowcase() {
  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 32, restDelta: 0.0005 });
  const glowX = useTransform(progress, [0, 0.5, 1], ["-12%", "10%", "0%"]);
  const bright = useTransform(progress, [0.6, 0.85], [0, 1]);

  return (
    <section ref={sectionRef} aria-label="From lecture to flashcards" className="relative h-[280vh] bg-night text-white lg:h-[420vh]">
      <div className="sticky top-17 h-[calc(100dvh-4.25rem)] overflow-hidden">
        <m.div aria-hidden="true" style={{ x: glowX }} className="showcase-glow" />
        <m.div aria-hidden="true" style={{ opacity: bright }} className="showcase-glow showcase-glow-bright" />

        <div className="relative mx-auto grid h-full max-w-6xl grid-cols-1 grid-rows-[auto_1fr] gap-x-12 px-5 pt-10 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:grid-rows-1 lg:pt-0">
          <div className="grid">
            {CALLOUTS.map((callout) => (
              <Callout key={callout.title} progress={progress} callout={callout} />
            ))}
          </div>
          <div aria-hidden="true" className="relative flex items-center justify-center">
            <Scene progress={progress} />
          </div>
        </div>

        <m.div aria-hidden="true" style={{ scaleX: progress }} className="absolute inset-x-0 bottom-0 h-1 origin-left bg-marker" />
      </div>
    </section>
  );
}

// Reduced motion: the same three moments, side by side and still
function StillShowcase() {
  const visuals = [
    <LectureSheet key="pdf" front />,
    <SummarySheet key="summary" />,
    <p key="card" className="flex h-full items-center justify-center bg-marker p-7 text-center font-display text-2xl font-bold">
      What are the three steps of the TCP handshake?
    </p>,
  ];

  return (
    <section aria-label="From lecture to flashcards" className="bg-night text-white">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-5 py-20 sm:px-8 lg:grid-cols-3">
        {CALLOUTS.map((callout, index) => (
          <div key={callout.title}>
            <div aria-hidden="true" className="h-96 w-72 max-w-full overflow-hidden rounded-md bg-white text-ink">
              {visuals[index]}
            </div>
            <h2 className="mt-8 text-3xl font-bold leading-tight">{callout.title}</h2>
            <p className="mt-3 text-lg leading-relaxed text-brand-300">{callout.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Showcase() {
  return useReducedMotion() ? <StillShowcase /> : <ScrollShowcase />;
}

export default Showcase;
