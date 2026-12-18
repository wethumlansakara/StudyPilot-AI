import { AnimatePresence, m } from "framer-motion";

function FormError({ message }) {
  return (
    <AnimatePresence>
      {message && (
        <m.div
          role="alert"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, x: [0, -8, 8, -4, 4, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
        >
          {message}
        </m.div>
      )}
    </AnimatePresence>
  );
}

export default FormError;
