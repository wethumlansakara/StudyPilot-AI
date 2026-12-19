import { useEffect, useState } from "react";

// "$x^2$" or "$$x^2$$". As in Pandoc, so that "$5 and $10" stays money: no
// space just inside the dollar signs, and no digit right after the last one.
const MATH = /\$\$[\s\S]+?\$\$|\$(?=[^\s$])(?:\\[^\n]|[^$\\\n])*(?<=\S)\$(?!\d)/g;

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;

export const hasMath = (text) => /\$[^$]|\\[([]/.test(text);

// Every way an AI writes mathematics turned into the one that the Markdown
// plugin reads, with other dollar signs kept out of its way
export function tidyMath(markdown) {
  return markdown
    .split(CODE)
    .map((part, index) => {
      // Every second part is code
      if (index % 2) {
        return part;
      }

      const text = part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => `$$${tex}$$`)
        .replace(/\\\((.+?)\\\)/g, (_, tex) => `$${tex.trim()}$`)
        // A formula on its own line needs its dollar signs on lines of their own
        .replace(/^([ \t]*)\$\$([\s\S]+?)\$\$[ \t]*$/gm, (_, indent, tex) => `${indent}$$\n${indent}${tex.trim()}\n${indent}$$`);

      let last = 0;
      let tidy = "";

      for (const match of text.matchAll(MATH)) {
        tidy += escapeDollars(text.slice(last, match.index)) + match[0];
        last = match.index + match[0].length;
      }

      return tidy + escapeDollars(text.slice(last));
    })
    .join("");
}

const escapeDollars = (text) => text.replace(/(?<!\\)\$/g, "\\$");

// Plain text as a list of strings and { tex }
export function splitMath(text) {
  const parts = [];
  let last = 0;

  for (const match of text.matchAll(MATH)) {
    parts.push(text.slice(last, match.index), { tex: match[0].replace(/^\$+|\$+$/g, "") });
    last = match.index + match[0].length;
  }

  return [...parts, text.slice(last)].filter(Boolean);
}

let loaded = null;

// The typesetter, once it's needed and has been fetched. Until then, and if
// that fails, null: the formula shows as it was written.
export function useMathPlugins(needed) {
  const [plugins, setPlugins] = useState(loaded);

  useEffect(() => {
    if (!needed || plugins) {
      return undefined;
    }

    let cancelled = false;

    import("./mathPlugins")
      .then((module) => {
        loaded = module;

        if (!cancelled) {
          setPlugins(module);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [needed, plugins]);

  return needed ? plugins : null;
}
