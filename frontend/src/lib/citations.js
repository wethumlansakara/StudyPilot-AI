// "[1]" or "[1, 2]" in an AI answer: the numbers of the sources it used
const MARKER = /\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g;

// A Markdown plugin that turns those into links to "#source-1". Numbers
// without a source are dropped. Code is left alone.
export function remarkCitations(count) {
  function split(text) {
    const nodes = [];
    let last = 0;

    for (const match of text.matchAll(MARKER)) {
      nodes.push({ type: "text", value: text.slice(last, match.index) });
      last = match.index + match[0].length;

      for (const number of match[1].split(",").map(Number)) {
        if (number >= 1 && number <= count) {
          nodes.push({ type: "link", url: `#source-${number}`, children: [{ type: "text", value: String(number) }] });
        }
      }
    }

    return [...nodes, { type: "text", value: text.slice(last) }];
  }

  function visit(node) {
    if (node.children && node.type !== "link") {
      node.children = node.children.flatMap((child) => (child.type === "text" ? split(child.value) : child));
      node.children.forEach(visit);
    }
  }

  return visit;
}

// The same answer without them, for where there are no sources to open.
// "list[1]" isn't one.
export function withoutCitations(text) {
  return text.replace(/(?<!\w)[ \t]?(?:\[\d{1,2}(?:\s*,\s*\d{1,2})*\])+/g, "").replace(/[ \t]+([.,;:!?])/g, "$1");
}
