/** Turns [1] into a link to the source list, leaving code and existing links alone. */
export function linkCitations(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(/\[(\d+)\](?!\()/g, (_, n) => `[\\[${n}\\]](#source-${n})`),
    )
    .join("");
}
