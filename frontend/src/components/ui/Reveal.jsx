import { m } from "framer-motion";

// Settles content into place the first time it scrolls into view.
function Reveal({ children, delay = 0, className = "", ...rest }) {
  return (
    <m.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -4% 0px" }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...rest}
    >
      {children}
    </m.div>
  );
}

export default Reveal;
