import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBJECT_LIST, type SubjectId } from './timetable.js';
import { SUBJECT_THEMES } from './subjectThemes.js';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Convert sRGB hex -> CIE Lab for perceptual color distance (Delta E76)
function hexToLab(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE(hexA: string, hexB: string): number {
  const [l1, a1, b1] = hexToLab(hexA);
  const [l2, a2, b2] = hexToLab(hexB);
  return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}

test('all 13 subjects have distinct light & dark color tokens', () => {
  assert.equal(SUBJECT_LIST.length, 13);
  const ids = SUBJECT_LIST.map((s) => s.id as SubjectId);

  for (const id of ids) {
    const entry = SUBJECT_THEMES[id];
    assert.ok(entry, `Missing theme for ${id}`);
    assert.ok(entry.light.main.startsWith('#'));
    assert.ok(entry.dark.main.startsWith('#'));
  }

  for (const mode of ['light', 'dark'] as const) {
    let minPair = { a: '', b: '', d: Infinity };
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const d = deltaE(SUBJECT_THEMES[ids[i]][mode].main, SUBJECT_THEMES[ids[j]][mode].main);
        if (d < minPair.d) minPair = { a: ids[i], b: ids[j], d };
        assert.ok(
          d >= 24,
          `${mode} colors too similar for ${ids[i]} (${SUBJECT_THEMES[ids[i]][mode].main}) and ${ids[j]} (${SUBJECT_THEMES[ids[j]][mode].main}): ΔE=${d.toFixed(1)}`
        );
      }
    }
    console.log(`[Color Distance] ${mode} minimum ΔE across 78 pairs: ${minPair.d.toFixed(1)} (${minPair.a} vs ${minPair.b})`);
  }
});

test('all 13 subjects satisfy WCAG AA (>= 4.5:1) foreground contrast in light and dark modes', () => {
  for (const sub of SUBJECT_LIST) {
    const theme = SUBJECT_THEMES[sub.id as SubjectId];
    const lightMainRatio = contrastRatio(theme.light.main, theme.light.textOnMain);
    assert.ok(
      lightMainRatio >= 4.5,
      `${sub.id} light main contrast failed WCAG AA: ${lightMainRatio.toFixed(2)}`
    );

    const lightSoftRatio = contrastRatio(theme.light.bgSoft, theme.light.textOnSoft);
    assert.ok(
      lightSoftRatio >= 4.5,
      `${sub.id} light soft contrast failed WCAG AA: ${lightSoftRatio.toFixed(2)}`
    );

    const darkMainRatio = contrastRatio(theme.dark.main, theme.dark.textOnMain);
    assert.ok(
      darkMainRatio >= 4.5,
      `${sub.id} dark main contrast failed WCAG AA: ${darkMainRatio.toFixed(2)}`
    );

    // Dark soft text sits on #0F172A surface blended with dark tint
    const darkSoftRatio = contrastRatio('#162036', theme.dark.textOnSoft);
    assert.ok(
      darkSoftRatio >= 4.5,
      `${sub.id} dark soft contrast failed WCAG AA: ${darkSoftRatio.toFixed(2)}`
    );
  }
});
