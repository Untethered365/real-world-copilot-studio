/* ============================================================
   markdown.js
   Tiny, dependency-free markdown → HTML renderer for bot replies.
   Handles the subset Copilot Studio typically emits: headings,
   bold/italic/code, links, unordered/ordered lists, blockquotes,
   horizontal rules and paragraphs. Output is escaped first, so
   raw HTML in the source is inert.
   ============================================================ */

(() => {
  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // Heuristic: does this text look like it's worth rendering as markdown?
  function looksLikeMarkdown(text) {
    if (!text) return false;
    return /(^|\n)\s*(#{1,4}\s|[-*]\s|\d+\.\s|>\s)|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`|^---$/m.test(text);
  }

  function inline(s) {
    let out = escapeHtml(s);
    // code spans first so their contents aren't further formatted
    out = out.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
    // links [label](url)
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const safe = url.replace(/"/g, "&quot;");
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    // bold, then italic
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/\b_([^_]+)_\b/g, "<em>$1</em>");
    return out;
  }

  function mdToHtml(src) {
    const lines = String(src).replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let listType = null; // "ul" | "ol" | null
    let paragraph = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        html.push(`<p>${inline(paragraph.join(" "))}</p>`);
        paragraph = [];
      }
    };
    const closeList = () => {
      if (listType) { html.push(`</${listType}>`); listType = null; }
    };

    for (const raw of lines) {
      const line = raw.trimEnd();

      if (!line.trim()) { flushParagraph(); closeList(); continue; }

      let m;
      if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
        flushParagraph(); closeList();
        html.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
      } else if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
        flushParagraph(); closeList();
        html.push("<hr>");
      } else if ((m = /^\s*>\s?(.*)$/.exec(line))) {
        flushParagraph(); closeList();
        html.push(`<blockquote>${inline(m[1])}</blockquote>`);
      } else if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) {
        flushParagraph();
        if (listType !== "ul") { closeList(); html.push("<ul>"); listType = "ul"; }
        html.push(`<li>${inline(m[1])}</li>`);
      } else if ((m = /^\s*\d+\.\s+(.*)$/.exec(line))) {
        flushParagraph();
        if (listType !== "ol") { closeList(); html.push("<ol>"); listType = "ol"; }
        html.push(`<li>${inline(m[1])}</li>`);
      } else {
        closeList();
        paragraph.push(line.trim());
      }
    }
    flushParagraph(); closeList();
    return html.join("\n");
  }

  window.looksLikeMarkdown = looksLikeMarkdown;
  window.mdToHtml = mdToHtml;
})();
