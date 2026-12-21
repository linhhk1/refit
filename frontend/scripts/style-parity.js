// Style parity check for a ported page. With the page open on the dev server, run in the browser:
//   await import("/scripts/style-parity.js");
//   await stylePairs("/absolute/path/to/design/About.dc.html");
//
// It loads the design file through Vite's /@fs/ route, serializes every inline style the design
// declares (bindings with {{holes}} skipped) the way the browser would, and compares that multiset
// with the inline styles rendered under `.rf`. `missing` lists design styles the page lacks (often
// a state not on screen); `extra` lists rendered styles the design never declares, such as a
// reordered or retyped property. refit.css matches selectors like [style*="padding: 96px 24px"]
// against this text, so `extra` should be empty.
window.stylePairs = async (designFile) => {
  const res = await fetch(`/@fs${designFile}`);
  if (!res.ok) throw new Error(`Cannot read ${designFile} (${res.status}); pass the absolute path of a file in design/`);
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const norm = (s) => {
    const d = document.createElement("div");
    d.setAttribute("style", s);
    return d.style.cssText;
  };
  const design = [...doc.querySelectorAll(".rf [style], .rf[style]")].map((e) => e.getAttribute("style")).filter((s) => !s.includes("{{")).map(norm);
  const live = [...document.querySelectorAll(".rf [style], .rf[style]")].map((e) => e.style.cssText);
  const count = (list) => list.reduce((m, s) => m.set(s, (m.get(s) ?? 0) + 1), new Map());
  const D = count(design), L = count(live);
  const diff = (a, b) => [...a].filter(([s, n]) => (b.get(s) ?? 0) < n).map(([s, n]) => [n - (b.get(s) ?? 0), s]);
  return { design: design.length, live: live.length, missing: diff(D, L), extra: diff(L, D) };
};
