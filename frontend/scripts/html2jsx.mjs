#!/usr/bin/env node
// Converts design markup (design/*.dc.html) to JSX, keeping classes, copy and inline styles verbatim.
// Inline style strings become style objects with the same properties, values and order, which
// refit.css relies on (see docs/architecture.md, Frontend).
//
// Usage: node scripts/html2jsx.mjs <file> [firstLine] [lastLine]
//   Prints JSX for the given 1-based inclusive line range (default: the whole <x-dc> body).
//
// What it does:
//   class/for/tabindex/... -> className/htmlFor/tabIndex/...; svg attributes -> camelCase
//   style="a: b; c: d"      -> style={{ a: "b", c: "d" }}
//   {{expr}}                -> {expr} (in text, attribute values and style values)
//   <sc-if value>, <sc-for> -> {cond && (<>...</>)} / {list.map((d, i) => (<Fragment key={i}>...</Fragment>))}
//   <a href="X.dc.html#h">  -> <Link to="/route#h">
//   /_blob/<id>             -> {imageUrl("site-...")}
// Holes stay as bare identifiers, so the TypeScript compiler lists every binding left to port.
import { readFileSync } from "node:fs";

const ROUTES = {
  Main: "/", Catalog: "/combos", Items: "/items", Detail: "/combos/C-TR02", Cart: "/cart",
  Passport: "/passport", Sell: "/sell", Partner: "/partner", Quote: "/partner/quotes",
  Payout: "/partner/payouts", Account: "/account", AccountOwned: "/account?tab=owned",
  AccountSell: "/account?tab=sell", About: "/about", Auth: "/login", Admin: "/admin/products",
  AdminOrders: "/admin/orders", AdminBuyin: "/admin/buyins", AdminClaims: "/admin/claims",
  AdminQC: "/admin/qc", AdminUsers: "/admin/users",
};

const BLOBS = {
  "5d9aa103859185dc1a6bf10b657668fa": "site-hero",
  f4f208806f9965452188e6ca4d3ea0f1: "site-workshop",
  "5e812c986caf79d4f261c183e94083c0": "site-qr-scan",
  c94179a2e1eaf469ebb9b5111a22fcc7: "site-delivery",
  "3876e5daa8241eb8da05da40d9c5f91e": "site-repair",
  a488a97e3dd505c5226f11ff8f8cbad4: "site-warehouse",
  "43141844b829cc1211eaac89995be766": "site-landlord",
  a2d4a0591df398ce89890b0537c12c90: "site-building",
  "06754a88fbad3a443711b4c08884e36a": "site-pickup",
};

const ATTRS = {
  class: "className", for: "htmlFor", tabindex: "tabIndex", maxlength: "maxLength",
  minlength: "minLength", inputmode: "inputMode", autocomplete: "autoComplete",
  novalidate: "noValidate", readonly: "readOnly", colspan: "colSpan", rowspan: "rowSpan",
  enterkeyhint: "enterKeyHint", autofocus: "autoFocus", datetime: "dateTime",
  srcset: "srcSet", crossorigin: "crossOrigin", "xlink:href": "xlinkHref", "xml:space": "xmlSpace",
};
const NUMERIC = new Set(["maxLength", "minLength", "tabIndex", "colSpan", "rowSpan", "rows", "cols", "size", "span"]);
const BOOLEAN = new Set(["novalidate", "open", "checked", "disabled", "required", "hidden", "readonly", "selected", "multiple", "autofocus"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const INLINE = new Set(["a", "span", "button", "strong", "em", "b", "i", "small", "code", "img", "input", "label", "select", "svg", "output", "abbr", "kbd", "s", "del", "sup", "sub", "mark", "time"]);

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const wholeHole = (v) => v.match(/^\{\{\s*([^}]+?)\s*\}\}$/)?.[1];

/** A value with holes as a JS expression: a string literal, the bare hole, or a template literal. */
function jsValue(raw) {
  const v = decode(raw);
  const whole = wholeHole(v);
  if (whole) return whole;
  if (!HOLE.test(v)) return JSON.stringify(v);
  HOLE.lastIndex = 0;
  return "`" + v.replace(/[`\\]/g, "\\$&").replace(/\$\{/g, "\\${").replace(HOLE, (_, e) => "${" + e + "}") + "`";
}

/** Split "a: b; c: url(x;y)" on top-level semicolons. */
function declarations(style) {
  const out = [];
  let depth = 0, quote = "", cur = "";
  for (const ch of style) {
    if (quote) { if (ch === quote) quote = ""; }
    else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === ";" && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((d) => d.trim()).filter(Boolean);
}

function styleObject(raw) {
  const props = declarations(raw).map((d) => {
    const i = d.indexOf(":");
    const name = d.slice(0, i).trim();
    const value = d.slice(i + 1).trim();
    const key = name.startsWith("--") ? JSON.stringify(name) : name.startsWith("-") ? camel(name.slice(1)).replace(/^./, (c) => c.toUpperCase()) : camel(name);
    return `${key}: ${jsValue(value)}`;
  });
  return `{{ ${props.join(", ")} }}`;
}

function convertAttrs(tag, attrText) {
  const out = [];
  let linkTo = null;
  const re = /([^\s=>/]+)(?:="([^"]*)"|='([^']*)')?/g;
  for (const m of attrText.matchAll(re)) {
    const name = m[1];
    const value = m[2] ?? m[3];
    const lower = name.toLowerCase();
    if (lower.startsWith("hint-placeholder")) continue;
    if (lower === "style" && value !== undefined) { out.push(`style=${styleObject(value)}`); continue; }
    if (tag === "a" && lower === "href" && value !== undefined) {
      const page = value.match(/^([A-Za-z]+)\.dc\.html(#.*)?$/);
      if (page && ROUTES[page[1]]) { linkTo = ROUTES[page[1]] + (page[2] ?? ""); continue; }
    }
    if (lower === "src" && value?.startsWith("/_blob/")) {
      const id = BLOBS[value.slice(7)];
      out.push(`src={imageUrl(${JSON.stringify(id ?? "TODO-" + value.slice(7))})}`);
      continue;
    }
    let jsxName = ATTRS[lower] ?? name;
    if (!ATTRS[lower] && name.includes("-") && !lower.startsWith("aria-") && !lower.startsWith("data-")) jsxName = camel(name);
    if (value === undefined || (BOOLEAN.has(lower) && value === "")) { out.push(jsxName); continue; }
    if (NUMERIC.has(jsxName) && /^-?\d+$/.test(value)) { out.push(`${jsxName}={${value}}`); continue; }
    const js = jsValue(value);
    out.push(js.startsWith('"') ? `${jsxName}=${js}` : `${jsxName}={${js}}`);
  }
  return { attrs: out, linkTo };
}

function textToJsx(text) {
  // Entities stay as written (JSX text understands them); braces and angle brackets get escaped.
  return text
    .split(/(\{\{[^}]+\}\})/)
    .map((part) => wholeHole(part) ? `{${wholeHole(part)}}` : part.replace(/[{}<>]/g, (c) => `{${JSON.stringify(c)}}`))
    .join("");
}

export function convert(html) {
  const tokens = [];
  const re = /<!--([\s\S]*?)-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:="[^"]*"|='[^']*')?)*)\s*(\/?)>/g;
  let last = 0;
  for (const m of html.matchAll(re)) {
    if (m.index > last) tokens.push({ kind: "text", text: html.slice(last, m.index) });
    if (m[1] !== undefined) tokens.push({ kind: "comment", text: m[1] });
    else if (m[2]) tokens.push({ kind: "close", tag: m[2].toLowerCase() });
    else tokens.push({ kind: "open", tag: m[3].toLowerCase(), attrs: m[4] ?? "", self: m[5] === "/" });
    last = m.index + m[0].length;
  }
  if (last < html.length) tokens.push({ kind: "text", text: html.slice(last) });

  const stack = [];
  // Tag of the element that ends just before token i, or starts just after it.
  const endsBefore = (i) => {
    const t = tokens[i - 1];
    return t && (t.kind === "close" || (t.kind === "open" && (t.self || VOID.has(t.tag)))) ? t.tag : null;
  };
  const startsAfter = (i) => {
    const t = tokens[i + 1];
    return t && t.kind === "open" ? t.tag : null;
  };
  let out = "";
  tokens.forEach((t, i) => {
    if (t.kind === "comment") { out += `{/*${t.text}*/}`; return; }
    if (t.kind === "text") {
      if (!t.text.includes("\n")) { out += textToJsx(t.text); return; }
      if (!t.text.trim()) {
        // A newline between two inline elements renders as a space in HTML; JSX would drop it.
        const prev = endsBefore(i), next = startsAfter(i);
        const inlineSpace = prev && next && INLINE.has(prev) && INLINE.has(next) && !["select", "tr", "tbody", "table"].includes(stack.at(-1));
        out += inlineSpace ? '{" "}\n' : "\n";
        return;
      }
      const collapsed = t.text.replace(/\s*\n\s*/g, " ");
      const lead = /^\s/.test(collapsed) && i > 0 ? '{" "}' : "";
      const trail = /\s$/.test(collapsed) ? '{" "}' : "";
      out += lead + textToJsx(collapsed.trim()) + trail;
      return;
    }
    if (t.kind === "close") {
      const open = stack.pop();
      if (open === "sc-if") out += "</>)}";
      else if (open === "sc-for") out += "</Fragment>))}";
      else if (open === "Link") out += "</Link>";
      else out += `</${t.tag}>`;
      return;
    }
    if (t.tag === "sc-if") {
      const value = t.attrs.match(/value="([^"]*)"/)?.[1] ?? "TODO";
      out += `{${jsValue(value)} && (<>`;
      stack.push("sc-if");
      return;
    }
    if (t.tag === "sc-for") {
      const list = t.attrs.match(/list="([^"]*)"/)?.[1] ?? "TODO";
      const as = t.attrs.match(/as="([^"]*)"/)?.[1] ?? "item";
      out += `{${jsValue(list)}.map((${as}, i) => (<Fragment key={i}>`;
      stack.push("sc-for");
      return;
    }
    const { attrs, linkTo } = convertAttrs(t.tag, t.attrs);
    const tag = linkTo !== null ? "Link" : t.tag;
    if (linkTo !== null) attrs.unshift(`to=${JSON.stringify(linkTo)}`);
    const head = `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}`;
    if (t.self || VOID.has(t.tag)) { out += head + " />"; return; }
    out += head + ">";
    stack.push(tag === "Link" ? "Link" : t.tag);
  });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, first, lastLine] = process.argv.slice(2);
  if (!file) { console.error("usage: html2jsx.mjs <file> [firstLine] [lastLine]"); process.exit(2); }
  const source = readFileSync(file, "utf8");
  let html;
  if (first) html = source.split("\n").slice(Number(first) - 1, lastLine ? Number(lastLine) : undefined).join("\n");
  else html = source.slice(source.indexOf("</helmet>") + 9, source.indexOf("</x-dc>"));
  process.stdout.write(convert(html) + "\n");
}
