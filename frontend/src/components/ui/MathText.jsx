import { hasMath, splitMath, useMathPlugins } from "../../lib/math";

// Plain text, such as a quiz question, with its $formulas$ typeset
function MathText({ children }) {
  const needed = hasMath(children);
  const plugins = useMathPlugins(needed);

  if (!plugins) {
    return children;
  }

  return splitMath(children).map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <span
        key={index}
        dangerouslySetInnerHTML={{ __html: plugins.katex.renderToString(part.tex, { throwOnError: false, errorColor: "currentColor" }) }}
      />
    )
  );
}

export default MathText;
