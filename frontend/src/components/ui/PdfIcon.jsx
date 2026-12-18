// The little red sheet that stands for a PDF
function PdfIcon({ ref, className = "", style }) {
  return (
    <span
      ref={ref}
      aria-hidden="true"
      style={style}
      className={`flex h-13 w-11 shrink-0 items-end justify-center rounded-lg rounded-tr-2xl bg-rose-600 pb-1.5 text-xs font-extrabold text-white ${className}`}
    >
      PDF
    </span>
  );
}

export default PdfIcon;
