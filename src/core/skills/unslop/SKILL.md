---
name: unslop
description: Top-1% designer-grade craft skill for websites, apps, dashboards, and 3D interfaces. Eliminates AI slop (purple gradients, glowing cards, gradient text, emoji badges, generic layouts) and enforces bespoke visual direction, 4px grid spacing, quiet chrome, intentional typography, and rich hero/3D moments. Licensed CC-BY-4.0 (Damir Sokolovsky, @heydamir).
---

# Unslop — Top-1% UI & Web Craft

Original skill by Damir Sokolovsky (@heydamir, https://heydamir.design/unslop), CC-BY-4.0.

## Core Design Mandate
- Never ship generic AI templates. Every screen must have a concrete **Direction**:
  - **Product**: One plain sentence defining what it is and who it serves.
  - **Character**: 2–3 concrete adjectives (e.g., `architectural, monochrome, tactile` — never filler like `sleek, modern, AI-powered`).
  - **World**: Ground palette, materials, lighting, and typography in the product's physical world.
  - **One Bright Moment**: Put visual richness into ONE hero element (e.g., a sculptural architectural 3D scene with cinematic camera motion, physically-based materials, key/rim lighting, and atmospheric fog) while keeping surrounding chrome quiet.
  - **Signature Detail**: One restrained, consistent motif across the experience.

## Strict Anti-Slop Rules (Apply in Order)
1. **Spacing**: Strict 4px grid (`4, 8, 12, 16, 20, 24, 32, 48, 64, 96`). Consistent alignment and padding.
2. **Color**: One world-tinted neutral ramp + THREE text roles (primary, secondary, muted) + at most ONE deliberate accent (minimum 4.5:1 contrast). Zero hue-to-hue gradients on surfaces, zero gradient text, zero neon borders, zero colored glows, zero background blobs.
3. **Icons & Copy**: No emoji decoration in labels/badges. Use crisp line icons (`lucide-react`, consistent stroke). Headlines are specific, restrained, free of exclamation marks or hype words (`unlock`, `revolutionize`, `supercharge`, `magic`).
4. **Typography**: One crisp interface sans + at most one display or mono partner. Weights 400–600 only, `tabular-nums` for figures, sentence case for UI labels, tight tracking only on large display headlines.
5. **Layout**: Intentional asymmetrical or edge-to-edge composition. Above-the-fold hero fills the viewport cleanly without empty dead bands; primary headline sits calmly over breathing space while the centerpiece 3D object/visual commands attention.
6. **3D & Motion Excellence**:
   - No pointless `animate-pulse`, bouncy springs, `transition-all`, or `hover:scale` jitter on cards.
   - For Three.js / React Three Fiber scenes: use scroll-linked damped camera trajectories (`THREE.MathUtils.damp` / lerp), dramatic key/fill/rim lighting + subtle volumetric fog, grounded shadows/materials, and smooth Lenis/scroll synchronization.
   - Always test/build cleanly (`npm run build` / TypeScript check) and verify visual composition before finishing.
