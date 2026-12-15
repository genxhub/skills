# Model Selection Guide (Visual & Logo Exploration)

Use this reference during **Stage 2** when running inside **GenX Pro** (or any client connected to GenX MCP / image generation tools).

## Mandatory Pre-Generation Protocol (GenX Pro)

1. Always offer the user a clear choice before spending credits:
   - **Fast single-model run** (1 best-fit standard-tier model), OR
   - **Cost-smart multi-model comparison** (2–3 models on the same brief so the user can compare styles side by side).
2. Always call `get_model_details(model_id)` before `generate_image` and **strictly obey its returned parameter schema**.
3. Confirm the chosen model(s), relative cost tier, and prompts with the user before calling `generate_image`.
4. Present generated candidates inside a dual-mode **`brand-kit/concepts.html`** preview (live Light / Dark toggle + every candidate shown on both light and dark cards at `120px`, `48px`, and `24px`) so the user can evaluate both themes before locking.

---

## Recommended GenX Pro Models by Brand Deliverable

| Deliverable | Best Default (Cost-Smart) | Optional Comparison / Premium Upgrade | Notes |
|---|---|---|---|
| **Editable Vector SVG Logo / Icon** | `recraft-v4.1-vector` *(standard)* | `recraft-v4.1-utility-vector` *(strict geometric)* · `recraft-v4.1-pro-vector` *(**premium ~4× cost** — use only if extra geometry complexity is needed)* | Outputs real, editable SVG paths. **Do NOT pass `negative_prompt`** — Recraft V4.1 rejects it with HTTP 400. |
| **Transparent PNG Mark / Emblem** | `nano-banana-3` (`background: "transparent"`) | `gpt-image-2.6-sunburst` | Low cost, native alpha transparency for clean drop-in marks on both light and dark surfaces. |
| **Wordmark / Typography Lockup** | `gpt-image-2.6-sunburst` | `gpt-image-2.6-flare` *(2× faster drafts)* · `muse-image-1.0` | Low cost with crisp literal lettering. Put exact brand text in double quotes. |
| **Brand World / Packaging / Hero Mockup** | `recraft-v4.1` or `flux-3.1-image` (`mode: "fast"`) | `recraft-v4.1-pro` *(**premium**)* · `flux-3.1-image` (`mode: "quality"`) · `nano-banana-pro` | Start with standard/fast for exploration; upgrade to Pro/Quality only on the locked direction if requested. |
| **Refining / Recoloring an Approved Image** | `flux-kontext-pro` | `gpt-image-2.6-sunburst` · `flux-3.1-image` · `nano-banana-3` | Edit-capable with `source_image`. **Never route edits to Recraft models** — Recraft ignores `source_image`. |

---

## Signature Multi-Model Shootout Presets

### Preset A — Cost-Smart Logo Mark Shootout (Recommended Default)
1. **`recraft-v4.1-vector`** — Minimal geometric vector emblem, flat solid shapes, 2 colors max, scalable to 24px, centered on neutral background. *(True editable SVG, standard tier)*
2. **`nano-banana-3`** (`background: "transparent"`) — Crisp modern brand emblem with native transparent background, clean silhouette, zero fine noise. *(Transparent PNG, low cost)*
3. **`gpt-image-2.6-sunburst`** *(optional 3rd)* — Balanced mark + `"BRAND NAME"` horizontal lockup on clean studio card. *(Typography + layout, low cost)*

*(Mention `recraft-v4.1-pro-vector` only as an optional premium upgrade if the user specifically asks for maximum vector fidelity.)*

### Preset B — Brand World & Hero Shootout (Optional)
1. **`recraft-v4.1`** — Editorial brand stationery / packaging flat-lay in the chosen palette.
2. **`flux-3.1-image`** — High-detail product/environment hero shot with crisp natural lighting.
3. **`nano-banana-pro`** — Authentic lifestyle scene showing the brand in real-world use.

---

## Prompting Rules by Provider Family

- **Recraft V4.1 (`recraft-v4.1-*`):** Concise design-brief phrasing ("minimal geometric vector mark", "flat solid shapes", "strict grid"). **Never send `negative_prompt`** — state exclusions positively in the main prompt instead (e.g., "flat solid shapes on plain canvas, clean edges").
- **OpenAI (`gpt-image-2.6-*`):** Order prompts as: background/scene → subject → typography/details → explicit exclusions ("no watermark, no extra text"). Put exact brand lettering in double quotes.
- **Flux (`flux-3.1-image`, `flux-2-*`):** Subject first, then lighting/material/style, then composition. Describe what you WANT — no negative prompts.
- **Nano Banana (`nano-banana-3`, `nano-banana-pro`):** Clear subject, framing, surface, and mood; set `background: "transparent"` on `nano-banana-3` for marks and cutouts.

---

## Graceful Fallback (When No Image Generation Tool Is Available)

If `generate_image` is not exposed in the current agent runtime (e.g., standalone Claude Code, Codex, Cursor, or offline mode) or the user prefers a zero-credit pure vector build:

1. Do **not** error out or ask the user to manually visit external tools.
2. Craft **3 distinct geometric/monogram SVG logo marks** directly in code (`viewBox="0 0 120 120"`, clean `<path>`/`<circle>`/`<rect>` geometry, zero external fonts inside the icon symbol).
3. Present them in a dual-mode **`brand-kit/concepts.html`** picker with a **live Light / Dark toggle** AND each mark shown simultaneously on light and dark cards at `120px`, `48px`, and `24px` (plus light/dark UI preview swatches) before Stage 3.
4. Use editorial typography, bold geometric composition, and live token color blocking so every deliverable looks agency-grade with zero image credits.
