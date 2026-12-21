# ReFit frontend

The web app of Pre-loved ReFit: Vite, React 19, TypeScript, React Router and TanStack Query. Each page is a port of one page of the design canvas in [`design/`](../design/). [Architecture](../docs/architecture.md#frontend) explains why ported pages keep the design's inline styles verbatim.

## Run it

Start the API on port 8000 first, with Docker or from [`backend/`](../backend/README.md). Then run the dev server on http://localhost:5173 from `frontend/`:

```bash
npm ci && npm run dev
```

Vite proxies `/api` to `http://127.0.0.1:8000`. Set `API_ORIGIN` to proxy somewhere else.

## Scripts

| Script | Does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run check` | Type check |
| `npm run build` | Type check and production build into `dist/` |
| `npm run gen:api` | Regenerate `src/api/schema.ts` from the running API's OpenAPI document |

Run `npm run gen:api` after every backend schema change, and commit the result.

## Code layout

| Path | Holds |
| --- | --- |
| `src/router.tsx` | Every route, with the role guards |
| `src/pages/` | One file per design page, with its CSS next to it |
| `src/components/` | The layouts (`StoreLayout`, `PartnerLayout`, `AdminShell`), header, footer, toast, QR code, grade stamp and status pill |
| `src/lib/status.ts` | Vietnamese status labels and pill classes for each audience |
| `src/lib/format.ts` | Money, date and phone formatting |
| `src/api/` | The fetch client, generated types and the session and cart hooks |
| `src/styles/refit.css` | The design's stylesheet, adapted as its header comment says |
| `scripts/html2jsx.mjs` | Converts design markup to JSX with style objects in the design's order |
| `scripts/style-parity.js` | Lists inline styles that differ between a rendered page and its design file |

## Port a design page

1. Convert the markup:

	```bash
	node scripts/html2jsx.mjs ../design/Catalog.dc.html
	```

2. Paste the output into the page, and replace the design's `{{holes}}`, `<sc-for>` and `<sc-if>` with state and API data.
3. Move the rules of the page's `<helmet><style>` block into `src/pages/<Page>.css`, scoped as `[data-page="<page>"] .rule`.
4. Run the dev server, open the page, and compare its inline styles with the design in the browser console:

	```js
	await import("/scripts/style-parity.js"); await stylePairs("/absolute/path/to/design/Catalog.dc.html")
	```

5. Check the page at 390 px wide. The mobile rules in `refit.css` apply only when the inline styles match the design.
