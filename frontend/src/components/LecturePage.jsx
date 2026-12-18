import Highlight from "./ui/Highlight";

// A lecture PDF page with the cited sentence highlighted: what the
// product does, shown instead of described.
function LecturePage({ className = "" }) {
  return (
    <div
      className={`bg-white px-7 pb-10 pt-8 text-ink border border-slate-200 sm:px-12 sm:pt-11 ${className}`}
    >
      <p className="flex justify-between text-xs text-slate-500">
        <span>Lecture_05.pdf</span>
        <span>Page 12</span>
      </p>

      <p className="mt-6 font-display text-2xl font-bold sm:text-3xl">
        Opening a TCP connection
      </p>

      <p className="mt-4 text-[15px] leading-7 text-slate-700 sm:text-base sm:leading-8">
        TCP is connection-oriented, so both hosts agree to talk before any data
        is sent.{" "}
        <Highlight delay={0.7} className="text-ink">
          The client sends SYN, the server replies with SYN-ACK, and the client
          confirms with ACK.
        </Highlight>{" "}
        Each side also chooses an initial sequence number, which keeps segments
        in order if the network delivers them out of turn.
      </p>
    </div>
  );
}

export default LecturePage;
