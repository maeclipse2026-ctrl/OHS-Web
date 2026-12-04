/**
 * Generates 13 scientifically & culturally accurate 4K (3840x2160) WebP subject banners
 * plus responsive 1280x720 and 640x360 WebP sizes in /public/subjects/.
 * Every subject has a unique color palette, main silhouette, composition, and verified symbols.
 */

import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { SUBJECT_THEMES } from '../shared/subjectThemes.js';

const OUT_DIR = path.resolve(process.cwd(), 'public/subjects');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Master vector canvas at 1920x1080 -> rendered at 2x density to crisp 3840x2160 (4K)
function wrapSvg(subjectId, innerContent, bgExtra = '') {
  const theme = SUBJECT_THEMES[subjectId].light;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.gradientFrom}" />
      <stop offset="52%" stop-color="${theme.gradientVia}" />
      <stop offset="100%" stop-color="${theme.gradientTo}" />
    </linearGradient>
    <radialGradient id="glow1" cx="24%" cy="22%" r="55%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="glow2" cx="82%" cy="80%" r="50%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
    <filter id="softShadow" x="-15%" y="-15%" width="135%" height="135%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000000" flood-opacity="0.24" />
    </filter>
    ${bgExtra}
  </defs>
  <rect width="1920" height="1080" fill="url(#bg)" />
  <rect width="1920" height="1080" fill="url(#glow1)" />
  <rect width="1920" height="1080" fill="url(#glow2)" />
  ${innerContent}
</svg>`;
}

// =========================================================================
// 1. CHEMISTRY — Violet (#7E3FF2): Conical flask + test tubes + Bunsen flame
//    + Periodic tiles (H=1, C=6, N=7, O=8, Na=11, Cl=17) + H2O (104.5°) + Benzene
//    (NO atom/electron orbits!)
// =========================================================================
function buildChemistrySvg() {
  const tiles = [
    { num: 1, sym: 'H', x: 1120, y: 120, fill: '#F472B6' },
    { num: 6, sym: 'C', x: 1300, y: 120, fill: '#38BDF8' },
    { num: 7, sym: 'N', x: 1480, y: 120, fill: '#34D399' },
    { num: 8, sym: 'O', x: 1660, y: 120, fill: '#FB7185' },
    { num: 11, sym: 'Na', x: 1300, y: 300, fill: '#FBBF24' },
    { num: 17, sym: 'Cl', x: 1480, y: 300, fill: '#A3E635' },
  ];

  const tileMarkup = tiles
    .map(
      (t) => `
    <g transform="translate(${t.x}, ${t.y})" filter="url(#softShadow)">
      <rect width="154" height="154" rx="22" fill="#FFFFFF" fill-opacity="0.16" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="3"/>
      <rect x="8" y="8" width="138" height="14" rx="7" fill="${t.fill}"/>
      <text x="20" y="54" font-family="DejaVu Sans, sans-serif" font-size="28" font-weight="700" fill="#FFFFFF" opacity="0.92">${t.num}</text>
      <text x="77" y="120" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="64" font-weight="800" fill="#FFFFFF">${t.sym}</text>
    </g>`
    )
    .join('');

  // Bent H2O molecule: O at (1250, 680), bond length 145, half-angle = 52.25° -> 104.5° exact!
  const ox = 1250, oy = 670, L = 148;
  const rad = (52.25 * Math.PI) / 180;
  const h1x = (ox - L * Math.sin(rad)).toFixed(1);
  const h1y = (oy + L * Math.cos(rad)).toFixed(1);
  const h2x = (ox + L * Math.sin(rad)).toFixed(1);
  const h2y = (oy + L * Math.cos(rad)).toFixed(1);

  // Benzene ring centered at (1640, 740), radius 118
  const bx = 1640, by = 740, br = 118;
  const hexPts = Array.from({ length: 6 }, (_, i) => {
    const a = ((i * 60 - 90) * Math.PI) / 180;
    return [bx + br * Math.cos(a), by + br * Math.sin(a)];
  });
  const hexPath = hexPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ' Z';
  const innerBars = [0, 2, 4]
    .map((i) => {
      const p1 = hexPts[i], p2 = hexPts[(i + 1) % 6];
      const cx1 = bx + (p1[0] - bx) * 0.78, cy1 = by + (p1[1] - by) * 0.78;
      const cx2 = bx + (p2[0] - bx) * 0.78, cy2 = by + (p2[1] - by) * 0.78;
      return `<line x1="${cx1.toFixed(1)}" y1="${cy1.toFixed(1)}" x2="${cx2.toFixed(1)}" y2="${cy2.toFixed(1)}" stroke="#E9D5FF" stroke-width="10" stroke-linecap="round"/>`;
    })
    .join('');

  const content = `
    <!-- Soft subtle hexagonal chemistry grid backdrop -->
    <g opacity="0.1" stroke="#FFFFFF" stroke-width="3" fill="none">
      <polygon points="180,140 240,175 240,245 180,280 120,245 120,175"/>
      <polygon points="300,210 360,245 360,315 300,350 240,315 240,245"/>
      <polygon points="180,280 240,315 240,385 180,420 120,385 120,315"/>
    </g>

    <!-- Bunsen burner + tripod + conical flask (left-center hero) -->
    <g filter="url(#softShadow)">
      <!-- Bunsen burner base & tube -->
      <path d="M405 975 L615 975 L580 935 L440 935 Z" fill="#1E1B4B"/>
      <rect x="492" y="790" width="36" height="150" rx="8" fill="#CBD5E1"/>
      <rect x="484" y="870" width="52" height="22" rx="6" fill="#64748B"/>
      <!-- Flame: outer amber + inner blue combustion cone -->
      <path d="M510 660 C556 715 554 778 510 794 C466 778 464 715 510 660 Z" fill="#FB923C"/>
      <path d="M510 704 C536 740 534 780 510 792 C486 780 484 740 510 704 Z" fill="#38BDF8"/>
      <path d="M510 738 C523 758 522 782 510 790 C498 782 497 758 510 738 Z" fill="#E0F2FE"/>

      <!-- Lab wire gauze & tripod legs -->
      <line x1="340" y1="680" x2="680" y2="680" stroke="#E2E8F0" stroke-width="12" stroke-linecap="round"/>
      <line x1="375" y1="684" x2="325" y2="975" stroke="#94A3B8" stroke-width="14" stroke-linecap="round"/>
      <line x1="645" y1="684" x2="695" y2="975" stroke="#94A3B8" stroke-width="14" stroke-linecap="round"/>

      <!-- Conical Erlenmeyer Flask sitting above Bunsen flame -->
      <path d="M455 215 L565 215 L565 345 L698 618 C712 648 690 676 656 676 L364 676 C330 676 308 648 322 618 L455 345 Z"
            fill="#FFFFFF" fill-opacity="0.16" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round"/>
      <!-- Glowing bubbling cyan-magenta chemical solution -->
      <path d="M398 468 L622 468 L688 614 C698 638 680 662 652 662 L368 662 C340 662 322 638 332 614 Z" fill="#22D3EE" fill-opacity="0.86"/>
      <ellipse cx="510" cy="468" rx="112" ry="18" fill="#67E8F9"/>
      <!-- Rim & measurement ticks -->
      <rect x="440" y="198" width="140" height="24" rx="12" fill="#FFFFFF"/>
      <g stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.75">
        <line x1="448" y1="530" x2="482" y2="530"/>
        <line x1="432" y1="575" x2="474" y2="575"/>
        <line x1="418" y1="620" x2="465" y2="620"/>
      </g>
      <!-- Rising reaction bubbles -->
      <circle cx="475" cy="590" r="18" fill="#FFFFFF" opacity="0.82"/>
      <circle cx="545" cy="545" r="24" fill="#FFFFFF" opacity="0.76"/>
      <circle cx="510" cy="495" r="14" fill="#FFFFFF" opacity="0.85"/>
      <circle cx="496" cy="410" r="16" fill="#A5F3FC" opacity="0.9"/>
      <circle cx="534" cy="340" r="20" fill="#F0ABFC" opacity="0.85"/>
      <circle cx="500" cy="268" r="12" fill="#FFFFFF" opacity="0.85"/>
      <circle cx="526" cy="146" r="18" fill="#FFFFFF" opacity="0.65"/>
      <circle cx="482" cy="108" r="11" fill="#F0ABFC" opacity="0.75"/>
    </g>

    <!-- Test tubes in wooden/acrylic rack -->
    <g transform="translate(755, 445)" filter="url(#softShadow)">
      <!-- Tube 1 (emerald) -->
      <rect x="36" y="18" width="66" height="330" rx="33" fill="#FFFFFF" fill-opacity="0.18" stroke="#FFFFFF" stroke-width="8"/>
      <path d="M44 172 L94 172 L94 314 C94 330 82 340 69 340 C56 340 44 330 44 314 Z" fill="#34D399"/>
      <rect x="28" y="8" width="82" height="16" rx="8" fill="#FFFFFF"/>
      <circle cx="66" cy="255" r="9" fill="#FFFFFF" opacity="0.8"/>
      <circle cx="76" cy="210" r="7" fill="#FFFFFF" opacity="0.8"/>

      <!-- Tube 2 (warm coral-pink) -->
      <rect x="148" y="42" width="66" height="306" rx="33" fill="#FFFFFF" fill-opacity="0.18" stroke="#FFFFFF" stroke-width="8"/>
      <path d="M156 150 L206 150 L206 314 C206 330 194 340 181 340 C168 340 156 330 156 314 Z" fill="#F472B6"/>
      <rect x="140" y="32" width="82" height="16" rx="8" fill="#FFFFFF"/>
      <circle cx="178" cy="220" r="10" fill="#FFFFFF" opacity="0.82"/>
      <circle cx="188" cy="176" r="6" fill="#FFFFFF" opacity="0.85"/>

      <!-- Rack bars -->
      <rect x="0" y="128" width="250" height="22" rx="10" fill="#FDE68A"/>
      <rect x="0" y="366" width="250" height="26" rx="12" fill="#F59E0B"/>
      <rect x="10" y="148" width="18" height="220" fill="#FBBF24"/>
      <rect x="222" y="148" width="18" height="220" fill="#FBBF24"/>
    </g>

    <!-- Periodic table tiles (exact atomic numbers: H=1, C=6, N=7, O=8, Na=11, Cl=17) -->
    ${tileMarkup}

    <!-- Bent H2O ball-and-stick model (exact 104.5 degrees) -->
    <g filter="url(#softShadow)">
      <line x1="${ox}" y1="${oy}" x2="${h1x}" y2="${h1y}" stroke="#E2E8F0" stroke-width="20" stroke-linecap="round"/>
      <line x1="${ox}" y1="${oy}" x2="${h2x}" y2="${h2y}" stroke="#E2E8F0" stroke-width="20" stroke-linecap="round"/>
      <!-- Angle arc 104.5° -->
      <path d="M ${ox - 46} ${oy + 36} A 58 58 0 0 0 ${ox + 46} ${oy + 36}" fill="none" stroke="#FDE047" stroke-width="4" stroke-dasharray="7 6"/>
      <text x="${ox}" y="${oy + 98}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="24" font-weight="700" fill="#FEF08A">104.5°</text>
      <!-- Oxygen atom -->
      <circle cx="${ox}" cy="${oy}" r="58" fill="#EF4444" stroke="#FFFFFF" stroke-width="5"/>
      <circle cx="${ox - 18}" cy="${oy - 18}" r="14" fill="#FFFFFF" opacity="0.38"/>
      <text x="${ox}" y="${oy + 15}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="44" font-weight="800" fill="#FFFFFF">O</text>
      <!-- Hydrogen atoms -->
      <circle cx="${h1x}" cy="${h1y}" r="38" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="4"/>
      <text x="${h1x}" y="${Number(h1y) + 12}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="34" font-weight="800" fill="#1E1B4B">H</text>
      <circle cx="${h2x}" cy="${h2y}" r="38" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="4"/>
      <text x="${h2x}" y="${Number(h2y) + 12}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="34" font-weight="800" fill="#1E1B4B">H</text>
    </g>

    <!-- Benzene ring (C6H6 hexagonal skeletal structure with alternating double bonds) -->
    <g filter="url(#softShadow)">
      <path d="${hexPath}" fill="#FFFFFF" fill-opacity="0.1" stroke="#FFFFFF" stroke-width="11" stroke-linejoin="round"/>
      ${innerBars}
    </g>
  `;
  return wrapSvg('CHEMISTRY', content);
}

// =========================================================================
// 2. BIOLOGY — Green (#2E9E4F): Right-handed DNA double helix (A-T, G-C color-coded),
//    Animal cell (membrane, nucleus, mitochondria), Plant leaf with veins, Microscope
// =========================================================================
function buildBiologySvg() {
  // Right-handed DNA double helix running vertically-diagonally across center (x=960)
  const rungCount = 11;
  const pairs = [
    ['A', 'T', '#FBBF24', '#FB7185'],
    ['G', 'C', '#38BDF8', '#C084FC'],
    ['T', 'A', '#FB7185', '#FBBF24'],
    ['C', 'G', '#C084FC', '#38BDF8'],
    ['A', 'T', '#FBBF24', '#FB7185'],
    ['G', 'C', '#38BDF8', '#C084FC'],
    ['G', 'C', '#38BDF8', '#C084FC'],
    ['T', 'A', '#FB7185', '#FBBF24'],
    ['A', 'T', '#FBBF24', '#FB7185'],
    ['C', 'G', '#C084FC', '#38BDF8'],
    ['T', 'A', '#FB7185', '#FBBF24'],
  ];

  const strand1Pts = [];
  const strand2Pts = [];
  let rungsSvg = '';
  for (let i = 0; i < rungCount; i++) {
    const t = i / (rungCount - 1);
    const y = 115 + t * 850;
    const phase = t * Math.PI * 2.2;
    const amp = 148;
    const cx = 960 + Math.sin(t * Math.PI) * 30;
    const x1 = cx + Math.sin(phase) * amp;
    const x2 = cx - Math.sin(phase) * amp;
    strand1Pts.push([x1, y]);
    strand2Pts.push([x2, y]);

    const [b1, b2, c1, c2] = pairs[i];
    const midX = (x1 + x2) / 2;
    const dist = Math.abs(x2 - x1);
    if (dist > 34) {
      rungsSvg += `
        <line x1="${x1.toFixed(1)}" y1="${y.toFixed(1)}" x2="${midX.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c1}" stroke-width="18" stroke-linecap="round"/>
        <line x1="${midX.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c2}" stroke-width="18" stroke-linecap="round"/>
        <circle cx="${midX.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#FFFFFF"/>
      `;
      if (dist > 140) {
        rungsSvg += `
          <text x="${((x1 + midX) / 2).toFixed(1)}" y="${(y + 7).toFixed(1)}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="22" font-weight="800" fill="#0F172A">${b1}</text>
          <text x="${((x2 + midX) / 2).toFixed(1)}" y="${(y + 7).toFixed(1)}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="22" font-weight="800" fill="#0F172A">${b2}</text>
        `;
      }
    }
  }

  const smoothCurve = (pts) => {
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const my = ((y0 + y1) / 2).toFixed(1);
      d += ` C ${x0.toFixed(1)} ${my}, ${x1.toFixed(1)} ${my}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const content = `
    <!-- Animal Cell Cross-Section (left) -->
    <g transform="translate(380, 560)" filter="url(#softShadow)">
      <!-- Plasma membrane -->
      <path d="M-240,-40 C-245,-190 -115,-275 45,-255 C195,-235 275,-120 250,45 C225,200 105,270 -55,255 C-205,240 -235,110 -240,-40 Z"
            fill="#DCFCE7" fill-opacity="0.92" stroke="#14532D" stroke-width="14"/>
      <path d="M-220,-35 C-224,-170 -106,-250 40,-232 C175,-215 248,-108 225,40 C203,182 95,244 -48,231 C-185,218 -216,100 -220,-35 Z"
            fill="#BBF7D0" stroke="#4ADE80" stroke-width="5" stroke-dasharray="12 10"/>
      <!-- Nucleus + Nucleolus -->
      <circle cx="-18" cy="-16" r="102" fill="#8B5CF6" stroke="#5B21B6" stroke-width="8"/>
      <circle cx="-32" cy="-28" r="40" fill="#4C1D95"/>
      <circle cx="-44" cy="-42" r="11" fill="#DDD6FE" opacity="0.6"/>
      <!-- Endoplasmic Reticulum folds -->
      <path d="M-128,-84 C-162,-20 -158,64 -92,108" fill="none" stroke="#6D28D9" stroke-width="10" stroke-linecap="round"/>
      <path d="M-150,-64 C-180,-8 -172,72 -106,124" fill="none" stroke="#7C3AED" stroke-width="8" stroke-linecap="round"/>
      <!-- Mitochondrion 1 -->
      <g transform="translate(125, -108) rotate(32)">
        <rect x="-56" y="-26" width="112" height="52" rx="26" fill="#F97316" stroke="#9A3412" stroke-width="5"/>
        <path d="M-40,0 Q-28,-16 -16,0 T8,0 T32,0 T42,0" fill="none" stroke="#FEF08A" stroke-width="6" stroke-linecap="round"/>
      </g>
      <!-- Mitochondrion 2 -->
      <g transform="translate(108, 128) rotate(-25)">
        <rect x="-58" y="-26" width="116" height="52" rx="26" fill="#F97316" stroke="#9A3412" stroke-width="5"/>
        <path d="M-40,0 Q-28,-16 -16,0 T8,0 T32,0 T42,0" fill="none" stroke="#FEF08A" stroke-width="6" stroke-linecap="round"/>
      </g>
      <!-- Ribosome & vesicle dots -->
      <circle cx="152" cy="18" r="14" fill="#38BDF8"/>
      <circle cx="-122" cy="145" r="18" fill="#10B981"/>
      <circle cx="18" cy="-165" r="12" fill="#F43F5E"/>
    </g>

    <!-- Right-handed DNA Double Helix (center hero) -->
    <g filter="url(#softShadow)">
      ${rungsSvg}
      <path d="${smoothCurve(strand1Pts)}" fill="none" stroke="#FFFFFF" stroke-width="24" stroke-linecap="round"/>
      <path d="${smoothCurve(strand2Pts)}" fill="none" stroke="#86EFAC" stroke-width="24" stroke-linecap="round"/>
    </g>

    <!-- Botanical Plant Leaf with Veins (top-right) -->
    <g transform="translate(1520, 260) rotate(-18)" filter="url(#softShadow)">
      <path d="M-190,70 C-110,-120 80,-160 220,-50 C140,120 -40,165 -190,70 Z" fill="#4ADE80" stroke="#14532D" stroke-width="9"/>
      <path d="M-235,92 Q-60,30 198,-42" fill="none" stroke="#14532D" stroke-width="9" stroke-linecap="round"/>
      <!-- Lateral veins -->
      <path d="M-110,48 L-58,-38 M-45,26 L18,-66 M24,4 L86,-80 M92,-16 L142,-72" stroke="#166534" stroke-width="6" stroke-linecap="round"/>
      <path d="M-92,42 L-22,94 M-26,20 L52,72 M42,-2 L112,40" stroke="#166534" stroke-width="6" stroke-linecap="round"/>
    </g>

    <!-- Compound Laboratory Microscope (bottom-right) -->
    <g transform="translate(1480, 690)" filter="url(#softShadow)">
      <!-- Base -->
      <rect x="-140" y="210" width="290" height="44" rx="22" fill="#0F172A"/>
      <rect x="-110" y="190" width="230" height="24" rx="10" fill="#334155"/>
      <!-- Curved C-arm -->
      <path d="M40 194 C155 150 165 -40 42 -118" fill="none" stroke="#F8FAFC" stroke-width="34" stroke-linecap="round"/>
      <!-- Focus knob -->
      <circle cx="116" cy="48" r="32" fill="#CBD5E1" stroke="#475569" stroke-width="7"/>
      <circle cx="116" cy="48" r="14" fill="#64748B"/>
      <!-- Stage & slide -->
      <rect x="-132" y="88" width="205" height="22" rx="8" fill="#1E293B"/>
      <rect x="-92" y="76" width="115" height="12" rx="4" fill="#BAE6FD"/>
      <!-- Light mirror -->
      <ellipse cx="-32" cy="166" rx="46" ry="12" fill="#FDE047"/>
      <!-- Optical body tube & eyepiece -->
      <g transform="translate(-22, -96) rotate(22)">
        <rect x="-26" y="-128" width="52" height="196" rx="14" fill="#F8FAFC" stroke="#334155" stroke-width="7"/>
        <rect x="-34" y="-154" width="68" height="32" rx="10" fill="#1E293B"/>
        <!-- Objective lenses -->
        <rect x="-20" y="68" width="18" height="46" rx="6" fill="#94A3B8"/>
        <rect x="6" y="68" width="18" height="58" rx="6" fill="#0F172A"/>
      </g>
    </g>
  `;
  return wrapSvg('BIOLOGY', content);
}

// =========================================================================
// 3. PHYSICS — Sky Blue (#1C8EE8): Glass Prism (exact Red->Violet spectrum),
//    Newton's cradle, Inclined plane with force arrows (N, mg, f), Bar Magnet
//    with field lines, Battery + Bulb circuit, Sine wave (NO atom!)
// =========================================================================
function buildPhysicsSvg() {
  const spectrum = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#3B82F6', '#4F46E5', '#8B5CF6'];
  // Prism triangle centered at (640, 560): apex (640, 320), left (415, 725), right (865, 725)
  const rays = spectrum
    .map((color, i) => {
      const yStart = 492 + i * 10;
      const yEnd = 415 + i * 44;
      const nextYStart = yStart + 11;
      const nextYEnd = yEnd + 45;
      return `<polygon points="738,${yStart} 1185,${yEnd} 1185,${nextYEnd} 744,${nextYStart}" fill="${color}" opacity="0.92"/>`;
    })
    .join('');

  // Sine wave points (bottom-right)
  const wavePts = [];
  for (let i = 0; i <= 80; i++) {
    const x = 1240 + (i / 80) * 560;
    const y = 900 - Math.sin((i / 80) * Math.PI * 4) * 70;
    wavePts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  const content = `
    <!-- Newton's Cradle (top-left) -->
    <g transform="translate(120, 78)" filter="url(#softShadow)">
      <rect x="0" y="0" width="410" height="18" rx="9" fill="#E2E8F0"/>
      <rect x="18" y="14" width="14" height="230" rx="6" fill="#CBD5E1"/>
      <rect x="378" y="14" width="14" height="230" rx="6" fill="#CBD5E1"/>
      <rect x="0" y="236" width="410" height="22" rx="11" fill="#0F172A"/>
      <!-- 4 resting spheres + 1 swung right sphere -->
      ${[104, 152, 200, 248]
        .map(
          (sx) => `
        <line x1="${sx}" y1="18" x2="${sx}" y2="174" stroke="#F8FAFC" stroke-width="4"/>
        <circle cx="${sx}" cy="182" r="24" fill="#E2E8F0" stroke="#475569" stroke-width="3"/>
        <circle cx="${sx - 7}" cy="174" r="7" fill="#FFFFFF"/>
      `
        )
        .join('')}
      <!-- Swung outer sphere -->
      <line x1="296" y1="18" x2="352" y2="152" stroke="#F8FAFC" stroke-width="4"/>
      <circle cx="356" cy="160" r="24" fill="#F8FAFC" stroke="#475569" stroke-width="3"/>
      <circle cx="349" cy="152" r="7" fill="#FFFFFF"/>
    </g>

    <!-- Optical Prism splitting white light into exact ROYGBIV spectrum (center hero) -->
    <g filter="url(#softShadow)">
      <!-- Incoming white light beam -->
      <polygon points="85,610 530,520 536,544 85,642" fill="#FFFFFF" opacity="0.95"/>
      <!-- Internal dispersion cone -->
      <polygon points="530,520 738,492 746,568 536,544" fill="#FFFFFF" opacity="0.34"/>
      <!-- Outgoing 7-band rainbow (Red top -> Violet bottom) -->
      ${rays}
      <!-- Glass prism -->
      <polygon points="640,320 415,725 865,725" fill="#FFFFFF" fill-opacity="0.18" stroke="#FFFFFF" stroke-width="11" stroke-linejoin="round"/>
      <line x1="640" y1="348" x2="462" y2="695" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="7" stroke-linecap="round"/>
    </g>

    <!-- Inclined Plane with accurate force vectors N, mg, f (top-right) -->
    <g transform="translate(1235, 115)" filter="url(#softShadow)">
      <!-- Ramp triangle (slope angle ~28°) -->
      <polygon points="30,305 565,305 565,55" fill="#FFFFFF" fill-opacity="0.2" stroke="#FFFFFF" stroke-width="8" stroke-linejoin="round"/>
      <!-- Block on slope centered around (325, 168) -->
      <g transform="translate(328, 134) rotate(-25)">
        <rect x="-56" y="-44" width="112" height="72" rx="12" fill="#FBBF24" stroke="#78350F" stroke-width="6"/>
        <!-- Normal force arrow N (perpendicular to slope) -->
        <line x1="0" y1="-44" x2="0" y2="-135" stroke="#4ADE80" stroke-width="8" stroke-linecap="round"/>
        <polygon points="0,-152 -14,-126 14,-126" fill="#4ADE80"/>
        <!-- Friction arrow f (up the slope) -->
        <line x1="56" y1="-6" x2="145" y2="-6" stroke="#F472B6" stroke-width="8" stroke-linecap="round"/>
        <polygon points="162,-6 136,-19 136,7" fill="#F472B6"/>
      </g>
      <!-- Gravity force arrow mg (strictly straight down!) -->
      <line x1="328" y1="142" x2="328" y2="275" stroke="#FB7185" stroke-width="8" stroke-linecap="round"/>
      <polygon points="328,292 314,264 342,264" fill="#FB7185"/>
      <text x="348" y="256" font-family="DejaVu Sans, sans-serif" font-size="30" font-weight="800" fill="#FFE4E6">mg</text>
      <text x="234" y="42" font-family="DejaVu Sans, sans-serif" font-size="30" font-weight="800" fill="#DCFCE7">N</text>
      <text x="458" y="44" font-family="DejaVu Sans, sans-serif" font-size="30" font-weight="800" fill="#FCE7F3">f</text>
    </g>

    <!-- Bar Magnet with magnetic field lines (bottom-left) -->
    <g transform="translate(150, 815)" filter="url(#softShadow)">
      <!-- Closed magnetic field loops -->
      <ellipse cx="220" cy="70" rx="235" ry="118" fill="none" stroke="#BAE6FD" stroke-width="5" stroke-dasharray="12 10" opacity="0.85"/>
      <ellipse cx="220" cy="70" rx="185" ry="82" fill="none" stroke="#E0F2FE" stroke-width="5" stroke-dasharray="10 8" opacity="0.9"/>
      <!-- Magnet body -->
      <rect x="70" y="34" width="150" height="72" rx="10" fill="#EF4444" stroke="#FFFFFF" stroke-width="5"/>
      <rect x="220" y="34" width="150" height="72" rx="10" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="5"/>
      <text x="145" y="84" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="40" font-weight="800" fill="#FFFFFF">N</text>
      <text x="295" y="84" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="40" font-weight="800" fill="#FFFFFF">S</text>
    </g>

    <!-- Simple Battery + Glowing Bulb Circuit (center-right) -->
    <g transform="translate(1280, 505)" filter="url(#softShadow)">
      <!-- Wire loop -->
      <rect x="30" y="75" width="420" height="190" rx="26" fill="none" stroke="#E0F2FE" stroke-width="9"/>
      <!-- Battery on left -->
      <rect x="0" y="112" width="62" height="116" rx="12" fill="#0F172A" stroke="#FFFFFF" stroke-width="5"/>
      <rect x="16" y="96" width="30" height="16" rx="4" fill="#FBBF24"/>
      <text x="31" y="152" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="28" font-weight="800" fill="#FDE047">+</text>
      <text x="31" y="212" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="30" font-weight="800" fill="#94A3B8">−</text>
      <!-- Glowing incandescent bulb on right -->
      <circle cx="450" cy="148" r="78" fill="#FEF08A" opacity="0.28"/>
      <circle cx="450" cy="148" r="52" fill="#FDE047" stroke="#FFFFFF" stroke-width="6"/>
      <path d="M434 156 Q442 128 450 156 T466 156" fill="none" stroke="#B45309" stroke-width="5"/>
      <rect x="428" y="196" width="44" height="30" rx="6" fill="#94A3B8" stroke="#334155" stroke-width="4"/>
    </g>

    <!-- Clean Sine Wave (bottom-right) -->
    <g filter="url(#softShadow)">
      <line x1="1220" y1="900" x2="1820" y2="900" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="4"/>
      <path d="${wavePts.join(' ')}" fill="none" stroke="#FEF08A" stroke-width="11" stroke-linecap="round"/>
    </g>
  `;
  return wrapSvg('PHYSICS', content);
}

// =========================================================================
// 4. MATH — Orange (#F76707): Compass drawing a circle, Right triangle with
//    Pythagorean squares (3-4-5), Protractor, Ruler, π, Graph axes with parabola, + − × ÷
// =========================================================================
function buildMathSvg() {
  // Right triangle vertices: C=(310, 740) right angle, A=(310, 500) leg a=240 (3u), B=(630, 740) leg b=320 (4u), hyp c=400 (5u)
  // Outward squares on each side:
  // Square on leg a (left): (70, 500)-(310, 500)-(310, 740)-(70, 740)
  // Square on leg b (bottom): (310, 740)-(630, 740)-(630, 1060) -> let's scale u=58: a=174, b=232, c=290 so it fits comfortably!
  const u = 56;
  const a = 3 * u; // 168
  const b = 4 * u; // 224
  const cx = 310, cy = 670;
  const ax = cx, ay = cy - a; // (310, 502)
  const bx = cx + b, by = cy; // (534, 670)
  // Vector A->B = (224, 168). Outward normal (up-right) = (168, -224)
  const h1x = ax + a, h1y = ay - b; // (478, 278)
  const h2x = bx + a, h2y = by - b; // (702, 446)

  // Parabola points on axes centered at (1540, 440)
  const paraPts = [];
  for (let i = -30; i <= 30; i++) {
    const px = 1540 + i * 7.2;
    const py = 465 - (i * i) * 0.34;
    paraPts.push(`${i === -30 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`);
  }

  // Ruler ticks
  const rulerTicks = Array.from({ length: 19 }, (_, i) => {
    const tx = 1190 + i * 32;
    const h = i % 2 === 0 ? 34 : 20;
    return `<line x1="${tx}" y1="885" x2="${tx}" y2="${885 + h}" stroke="#7C2D12" stroke-width="4"/>`;
  }).join('');

  const content = `
    <!-- Faint coordinate grid backdrop -->
    <g stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2">
      ${Array.from({ length: 16 }, (_, i) => `<line x1="${i * 128}" y1="0" x2="${i * 128}" y2="1080"/>`).join('')}
      ${Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${i * 128}" x2="1920" y2="${i * 128}"/>`).join('')}
    </g>

    <!-- Pythagorean Theorem Right Triangle with exact squares on all 3 sides (left) -->
    <g filter="url(#softShadow)">
      <!-- Square on leg a (3x3) -->
      <rect x="${cx - a}" y="${ay}" width="${a}" height="${a}" fill="#FEF08A" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="6"/>
      <!-- Square on leg b (4x4) -->
      <rect x="${cx}" y="${cy}" width="${b}" height="${b}" fill="#38BDF8" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="6"/>
      <!-- Square on hypotenuse c (5x5) -->
      <polygon points="${ax},${ay} ${bx},${by} ${h2x},${h2y} ${h1x},${h1y}" fill="#FFFFFF" fill-opacity="0.26" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/>
      <!-- Right triangle -->
      <polygon points="${cx},${cy} ${ax},${ay} ${bx},${by}" fill="#1E293B" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/>
      <!-- Right angle marker -->
      <polyline points="${cx + 28},${cy} ${cx + 28},${cy - 28} ${cx},${cy - 28}" fill="none" stroke="#FDE047" stroke-width="5"/>
    </g>

    <!-- Geometric Compass drawing a crisp circle (center hero) -->
    <g filter="url(#softShadow)">
      <!-- Drawn circle -->
      <circle cx="965" cy="640" r="215" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-dasharray="18 12"/>
      <circle cx="965" cy="640" r="9" fill="#FEF08A"/>
      <!-- Compass legs -->
      <line x1="965" y1="260" x2="965" y2="640" stroke="#F8FAFC" stroke-width="22" stroke-linecap="round"/>
      <line x1="965" y1="260" x2="1174" y2="624" stroke="#E2E8F0" stroke-width="22" stroke-linecap="round"/>
      <!-- Needle & pencil tip -->
      <polygon points="956,612 974,612 965,644" fill="#0F172A"/>
      <polygon points="1162,600 1184,612 1178,638" fill="#FACC15"/>
      <!-- Hinge & grip handle -->
      <rect x="950" y="195" width="30" height="65" rx="12" fill="#0F172A"/>
      <circle cx="965" cy="264" r="34" fill="#1E293B" stroke="#FFFFFF" stroke-width="7"/>
      <circle cx="965" cy="264" r="12" fill="#FACC15"/>
      <!-- Cross arc gauge -->
      <path d="M965 440 A 180 180 0 0 1 1068 424" fill="none" stroke="#FEF08A" stroke-width="8"/>
    </g>

    <!-- Graph Axes with Parabola (top-right) -->
    <g filter="url(#softShadow)">
      <rect x="1285" y="100" width="510" height="430" rx="28" fill="#FFFFFF" fill-opacity="0.14" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="4"/>
      <!-- Axes -->
      <line x1="1325" y1="465" x2="1755" y2="465" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
      <line x1="1540" y1="505" x2="1540" y2="132" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
      <!-- Arrowheads -->
      <polygon points="1765,465 1742,453 1742,477" fill="#FFFFFF"/>
      <polygon points="1540,122 1528,145 1552,145" fill="#FFFFFF"/>
      <!-- Parabola -->
      <path d="${paraPts.join(' ')}" fill="none" stroke="#FEF08A" stroke-width="11" stroke-linecap="round"/>
      <circle cx="1540" cy="465" r="10" fill="#FEF08A"/>
    </g>

    <!-- Protractor & Graduated Ruler (bottom-right) -->
    <g filter="url(#softShadow)">
      <!-- Protractor -->
      <path d="M1325 835 A 190 190 0 0 1 1705 835 Z" fill="#FFFFFF" fill-opacity="0.24" stroke="#FFFFFF" stroke-width="8"/>
      <path d="M1405 835 A 110 110 0 0 1 1625 835 Z" fill="#F76707" fill-opacity="0.65" stroke="#FFFFFF" stroke-width="5"/>
      ${Array.from({ length: 13 }, (_, i) => {
        const ang = (i * 15 * Math.PI) / 180;
        const x1 = 1515 - Math.cos(ang) * 190;
        const y1 = 835 - Math.sin(ang) * 190;
        const x2 = 1515 - Math.cos(ang) * 162;
        const y2 = 835 - Math.sin(ang) * 162;
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#FFFFFF" stroke-width="4"/>`;
      }).join('')}
      <!-- Ruler -->
      <rect x="1165" y="885" width="635" height="92" rx="16" fill="#FDE68A" stroke="#FFFFFF" stroke-width="5"/>
      ${rulerTicks}
    </g>

    <!-- Crisp lowercase π (custom mathematical curve) and + − × ÷ symbols -->
    <g transform="translate(155, 130)" filter="url(#softShadow)">
      <path d="M0 32 C16 6 58 6 112 10 L176 10 L170 36 L136 36 L124 128 C122 146 132 152 146 144 L154 166 C128 182 94 176 96 138 L108 36 L64 36 L48 168 L18 168 L36 36 L14 36 C8 36 4 42 0 50 Z"
            fill="#FFFFFF"/>
    </g>
    <g filter="url(#softShadow)" font-family="DejaVu Sans, sans-serif" font-weight="800" fill="#FEF08A" font-size="76">
      <text x="770" y="185">+</text>
      <text x="1145" y="210">−</text>
      <text x="780" y="965">×</text>
      <text x="1085" y="965">÷</text>
    </g>
  `;
  return wrapSvg('MATH', content);
}

// =========================================================================
// 5. ARABIC — Chocolate Brown (#7A4B2A): Qalam calligraphy pen + Inkwell,
//    Open book, accurately connected Arabic letters, calligraphic flourishes
// =========================================================================
function buildArabicSvg() {
  const content = `
    <!-- Graceful sweeping gold calligraphic ribbon flourishes -->
    <path d="M120 820 C360 660 540 940 960 880 C1340 820 1560 640 1810 730"
          fill="none" stroke="#FDE68A" stroke-opacity="0.32" stroke-width="18" stroke-linecap="round"/>
    <path d="M140 240 C480 120 720 340 1120 220 C1420 130 1650 220 1820 165"
          fill="none" stroke="#FDE68A" stroke-opacity="0.24" stroke-width="12" stroke-linecap="round"/>

    <!-- Open Antique Parchment Book (center-left hero) -->
    <g transform="translate(590, 610)" filter="url(#softShadow)">
      <!-- Leather cover back -->
      <rect x="-430" y="-180" width="860" height="410" rx="28" fill="#3B1E0D" stroke="#F59E0B" stroke-width="6"/>
      <!-- Left curved page -->
      <path d="M-402 -156 C-260 -195 -95 -192 0 -138 L0 202 C-95 152 -260 154 -402 190 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="4"/>
      <!-- Right curved page -->
      <path d="M402 -156 C260 -195 95 -192 0 -138 L0 202 C95 152 260 154 402 190 Z" fill="#FEF3C7" stroke="#D97706" stroke-width="4"/>
      <!-- Center spine crease -->
      <line x1="0" y1="-138" x2="0" y2="202" stroke="#B45309" stroke-width="6"/>
      <!-- Page decorative lines (left) -->
      <g stroke="#92400E" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round">
        <line x1="-340" y1="-65" x2="-60" y2="-65"/>
        <line x1="-340" y1="-15" x2="-60" y2="-15"/>
        <line x1="-340" y1="35" x2="-60" y2="35"/>
        <line x1="-340" y1="85" x2="-120" y2="85"/>
      </g>
      <!-- Elegant connected Arabic word on right page -->
      <text x="200" y="38" text-anchor="middle" font-family="Noto Naskh Arabic, Noto Sans Arabic, serif" font-size="88" font-weight="700" fill="#583319">العربية</text>
      <!-- Bookmark ribbon -->
      <path d="M-16 198 L16 198 L16 310 L0 282 L-16 310 Z" fill="#D97706"/>
    </g>

    <!-- Floating Classical Arabic Letters (accurately shaped via Noto Naskh Arabic) -->
    <g filter="url(#softShadow)" font-family="Noto Naskh Arabic, Noto Sans Arabic, serif" font-weight="700" fill="#FEF3C7">
      <text x="330" y="290" text-anchor="middle" font-size="195">ض</text>
      <text x="720" y="235" text-anchor="middle" font-size="135" fill="#FDE68A">ق</text>
      <text x="1050" y="280" text-anchor="middle" font-size="155">ن</text>
      <text x="1480" y="265" text-anchor="middle" font-size="145" fill="#FDE68A">ع</text>
    </g>

    <!-- Ceramic Inkwell & Calligraphy Reed Pen (Qalam) (right foreground) -->
    <g transform="translate(1480, 745)" filter="url(#softShadow)">
      <!-- Inkwell bottle -->
      <path d="M-110 -15 L110 -15 L138 145 C144 176 120 202 88 202 L-88 202 C-120 202 -144 176 -138 145 Z"
            fill="#1C1917" stroke="#F59E0B" stroke-width="8"/>
      <rect x="-72" y="-76" width="144" height="64" rx="16" fill="#292524" stroke="#F59E0B" stroke-width="7"/>
      <ellipse cx="0" cy="-76" rx="64" ry="18" fill="#0C0A09" stroke="#FDE68A" stroke-width="4"/>
      <!-- Golden decorative medallion on inkwell -->
      <polygon points="0,35 34,88 0,141 -34,88" fill="#F59E0B" opacity="0.88"/>
      <!-- Reed Qalam Calligraphy Pen resting diagonally -->
      <g transform="translate(-85, -180) rotate(-36)">
        <rect x="-18" y="-340" width="36" height="440" rx="14" fill="#D97706" stroke="#FEF3C7" stroke-width="5"/>
        <rect x="-18" y="-110" width="36" height="24" fill="#78350F"/>
        <!-- Chiseled diagonal calligraphy nib -->
        <path d="M-18 100 L18 100 L8 192 L-16 172 Z" fill="#451A03" stroke="#FEF3C7" stroke-width="4"/>
        <line x1="-3" y1="104" x2="-3" y2="178" stroke="#FEF3C7" stroke-width="3"/>
      </g>
      <!-- Ink droplets -->
      <path d="M-215 160 C-192 125 -172 162 -192 192 C-212 192 -232 178 -215 160 Z" fill="#1C1917" stroke="#FDE68A" stroke-width="3"/>
    </g>
  `;
  return wrapSvg('ARABIC', content);
}

// =========================================================================
// 6. ISLAMIC STUDIES — Gold (#D4A017): Mosque dome & minarets, Crescent,
//    8-pointed geometric Islamic star pattern, Prayer beads, Quran stand
//    with closed ornamental book, Hanging lantern.
//    STRICT: ZERO Quranic verses, ZERO people or living beings!
// =========================================================================
function buildIslamicSvg() {
  // 8-pointed Rub el Hizb geometric pattern in subtle background
  const stars = [];
  for (let gx = 160; gx <= 1760; gx += 320) {
    for (let gy = 180; gy <= 900; gy += 360) {
      stars.push(`
        <g transform="translate(${gx}, ${gy})" opacity="0.14" fill="none" stroke="#FFFFFF" stroke-width="4">
          <rect x="-64" y="-64" width="128" height="128"/>
          <rect x="-64" y="-64" width="128" height="128" transform="rotate(45)"/>
          <circle cx="0" cy="0" r="24"/>
        </g>
      `);
    }
  }

  // Prayer beads (Misbaha) curve
  const beadCount = 19;
  const beads = Array.from({ length: beadCount }, (_, i) => {
    const t = i / (beadCount - 1);
    const angle = Math.PI * 0.15 + t * Math.PI * 0.7;
    const bx = 420 + Math.cos(angle) * 205;
    const by = 785 + Math.sin(angle) * 135;
    return `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="16" fill="#065F46" stroke="#FEF3C7" stroke-width="4"/>`;
  }).join('');

  const content = `
    ${stars.join('')}

    <!-- Crescent Moon (top-left) -->
    <g transform="translate(260, 210)" filter="url(#softShadow)">
      <path d="M40,-105 A112,112 0 1,0 40,105 A86,86 0 1,1 40,-105 Z" fill="#FFFBEB"/>
    </g>

    <!-- Hanging Brass Islamic Lantern (Fanous) (top-center-left) -->
    <g transform="translate(650, 0)" filter="url(#softShadow)">
      <line x1="0" y1="0" x2="0" y2="145" stroke="#FEF3C7" stroke-width="8"/>
      <circle cx="0" cy="158" r="18" fill="none" stroke="#FEF3C7" stroke-width="7"/>
      <path d="M-46 218 Q0 165 46 218 Z" fill="#78350F" stroke="#FEF3C7" stroke-width="6"/>
      <polygon points="-58,218 58,218 76,365 -76,365" fill="#FEF08A" stroke="#78350F" stroke-width="8"/>
      <!-- Warm lantern inner glow -->
      <polygon points="-32,235 32,235 44,348 -44,348" fill="#FFFFFF" opacity="0.72"/>
      <path d="M-54 365 L54 365 L0 412 Z" fill="#78350F" stroke="#FEF3C7" stroke-width="6"/>
    </g>

    <!-- Mosque with Central Dome & Twin Minarets (center-right hero) -->
    <g transform="translate(1280, 920)" filter="url(#softShadow)">
      <!-- Platform base -->
      <rect x="-460" y="0" width="920" height="44" rx="18" fill="#451A03"/>
      <!-- Main facade -->
      <rect x="-310" y="-235" width="620" height="235" rx="14" fill="#FFFBEB" stroke="#78350F" stroke-width="8"/>
      <!-- Central main dome -->
      <path d="M-210 -235 C-210 -445 -70 -545 0 -610 C70 -545 210 -445 210 -235 Z" fill="#065F46" stroke="#FEF3C7" stroke-width="10"/>
      <!-- Finial + small crescent on dome -->
      <line x1="0" y1="-610" x2="0" y2="-675" stroke="#FFFBEB" stroke-width="8" stroke-linecap="round"/>
      <path d="M12,-708 A26,26 0 1,0 12,-662 A20,20 0 1,1 12,-708 Z" fill="#FFFBEB"/>
      <!-- Pointed Islamic arches -->
      <path d="M-75 0 L-75 -112 Q0 -195 75 -112 L75 0 Z" fill="#065F46"/>
      <path d="M-235 0 L-235 -84 Q-185 -140 -135 -84 L-135 0 Z" fill="#92400E"/>
      <path d="M135 0 L135 -84 Q185 -140 235 -84 L235 0 Z" fill="#92400E"/>

      <!-- Left Minaret -->
      <rect x="-418" y="-560" width="76" height="560" rx="12" fill="#FFFBEB" stroke="#78350F" stroke-width="8"/>
      <rect x="-432" y="-445" width="104" height="24" rx="8" fill="#065F46"/>
      <path d="M-418 -560 Q-380 -640 -342 -560 Z" fill="#065F46" stroke="#FEF3C7" stroke-width="6"/>
      <line x1="-380" y1="-625" x2="-380" y2="-665" stroke="#FFFBEB" stroke-width="6"/>

      <!-- Right Minaret -->
      <rect x="342" y="-560" width="76" height="560" rx="12" fill="#FFFBEB" stroke="#78350F" stroke-width="8"/>
      <rect x="328" y="-445" width="104" height="24" rx="8" fill="#065F46"/>
      <path d="M342 -560 Q380 -640 418 -560 Z" fill="#065F46" stroke="#FEF3C7" stroke-width="6"/>
      <line x1="380" y1="-625" x2="380" y2="-665" stroke="#FFFBEB" stroke-width="6"/>
    </g>

    <!-- Quran Stand (Rehal) with Closed Ornamental Book (left foreground, NO verses) -->
    <g transform="translate(420, 665)" filter="url(#softShadow)">
      <!-- X-frame carved wooden stand -->
      <line x1="-155" y1="165" x2="125" y2="-95" stroke="#78350F" stroke-width="34" stroke-linecap="round"/>
      <line x1="155" y1="165" x2="-125" y2="-95" stroke="#92400E" stroke-width="34" stroke-linecap="round"/>
      <!-- Closed book resting on stand with purely geometric ornament -->
      <g transform="translate(0, -108) rotate(-14)">
        <rect x="-155" y="-54" width="310" height="84" rx="14" fill="#065F46" stroke="#FEF3C7" stroke-width="7"/>
        <rect x="-135" y="-38" width="270" height="52" rx="8" fill="none" stroke="#FBBF24" stroke-width="4"/>
        <!-- Purely geometric 8-point medallion -->
        <rect x="-18" y="-28" width="36" height="36" fill="#FBBF24"/>
        <rect x="-18" y="-28" width="36" height="36" fill="#FBBF24" transform="rotate(45 0 -10)"/>
      </g>
    </g>

    <!-- Prayer Beads (Misbaha) draped cleanly below stand -->
    <g filter="url(#softShadow)">
      ${beads}
      <!-- Tassel -->
      <rect x="410" y="925" width="20" height="44" rx="8" fill="#FBBF24"/>
      <line x1="414" y1="969" x2="404" y2="1012" stroke="#FEF3C7" stroke-width="6" stroke-linecap="round"/>
      <line x1="420" y1="969" x2="420" y2="1018" stroke="#FEF3C7" stroke-width="6" stroke-linecap="round"/>
      <line x1="426" y1="969" x2="436" y2="1012" stroke="#FEF3C7" stroke-width="6" stroke-linecap="round"/>
    </g>
  `;
  return wrapSvg('ISLAMIC', content);
}

// =========================================================================
// 7. ART — Hot Pink (#E0338F): Studio Easel, Paint Palette, Brushes,
//    12-Hue Color Wheel, Paint Splashes, Colored Pencils
// =========================================================================
function buildArtSvg() {
  const wheelColors = [
    '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#84CC16', '#22C55E',
    '#14B8A6', '#06B6D4', '#3B82F6', '#6366F1', '#A855F7', '#EC4899',
  ];
  const wx = 1575, wy = 285, wr = 178;
  const wheelSlices = wheelColors
    .map((c, i) => {
      const a1 = ((i * 30 - 90) * Math.PI) / 180;
      const a2 = (((i + 1) * 30 - 90) * Math.PI) / 180;
      const x1 = wx + wr * Math.cos(a1), y1 = wy + wr * Math.sin(a1);
      const x2 = wx + wr * Math.cos(a2), y2 = wy + wr * Math.sin(a2);
      return `<path d="M ${wx} ${wy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${wr} ${wr} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${c}" stroke="#FFFFFF" stroke-width="3"/>`;
    })
    .join('');

  const content = `
    <!-- Vibrant Paint Splashes -->
    <g opacity="0.88">
      <circle cx="885" cy="195" r="56" fill="#FDE047"/>
      <circle cx="955" cy="145" r="24" fill="#FDE047"/>
      <circle cx="820" cy="140" r="18" fill="#38BDF8"/>
      <circle cx="1220" cy="870" r="46" fill="#38BDF8"/>
      <circle cx="1290" cy="925" r="22" fill="#4ADE80"/>
      <circle cx="240" cy="185" r="34" fill="#FB923C"/>
    </g>

    <!-- Wooden Studio Easel with Painted Canvas (left) -->
    <g transform="translate(425, 580)" filter="url(#softShadow)">
      <!-- Tripod legs -->
      <line x1="0" y1="-410" x2="-210" y2="415" stroke="#92400E" stroke-width="26" stroke-linecap="round"/>
      <line x1="0" y1="-410" x2="210" y2="415" stroke="#92400E" stroke-width="26" stroke-linecap="round"/>
      <line x1="0" y1="-410" x2="0" y2="395" stroke="#78350F" stroke-width="22" stroke-linecap="round"/>
      <!-- Canvas frame -->
      <rect x="-220" y="-290" width="440" height="350" rx="16" fill="#FFFBEB" stroke="#D97706" stroke-width="14"/>
      <!-- Expressive abstract landscape brushstrokes on canvas -->
      <circle cx="105" cy="-190" r="52" fill="#FBBF24"/>
      <path d="M-206 46 Q-95 -140 20 -30 T206 -65 L206 46 Z" fill="#38BDF8"/>
      <path d="M-206 46 Q-60 -65 65 8 T206 -12 L206 46 Z" fill="#22C55E"/>
      <path d="M-190 -150 C-110 -220 -20 -130 55 -180" fill="none" stroke="#EC4899" stroke-width="22" stroke-linecap="round"/>
      <!-- Easel ledge -->
      <rect x="-252" y="54" width="504" height="30" rx="12" fill="#B45309"/>
    </g>

    <!-- Large Artist Paint Palette + Crossed Brushes (center-right hero) -->
    <g transform="translate(1080, 565)" filter="url(#softShadow)">
      <path d="M-260,-30 C-265,-195 -85,-275 110,-230 C275,-192 315,-45 235,75 C175,165 65,120 42,190 C22,250 -105,270 -195,185 C-255,128 -256,50 -260,-30 Z"
            fill="#FDE68A" stroke="#FFFFFF" stroke-width="10"/>
      <!-- Thumb hole -->
      <ellipse cx="145" cy="18" rx="44" ry="34" fill="#CC217E"/>
      <!-- Paint dollops -->
      <circle cx="-165" cy="-78" r="38" fill="#EF4444"/>
      <circle cx="-68" cy="-152" r="38" fill="#F59E0B"/>
      <circle cx="52" cy="-154" r="38" fill="#22C55E"/>
      <circle cx="152" cy="-102" r="38" fill="#3B82F6"/>
      <circle cx="-158" cy="48" r="38" fill="#8B5CF6"/>
      <circle cx="-58" cy="135" r="36" fill="#06B6D4"/>

      <!-- Crossed Paintbrush 1 -->
      <g transform="translate(-10, -25) rotate(38)">
        <rect x="-12" y="-265" width="24" height="340" rx="12" fill="#1E293B"/>
        <rect x="-14" y="55" width="28" height="44" rx="4" fill="#CBD5E1"/>
        <path d="M-16 98 L16 98 C24 148 8 182 0 198 C-8 182 -24 148 -16 98 Z" fill="#38BDF8"/>
      </g>
      <!-- Crossed Paintbrush 2 -->
      <g transform="translate(45, -10) rotate(-32)">
        <rect x="-11" y="-250" width="22" height="320" rx="11" fill="#F97316"/>
        <rect x="-13" y="52" width="26" height="40" rx="4" fill="#E2E8F0"/>
        <path d="M-15 92 L15 92 C22 140 6 172 0 186 C-6 172 -22 140 -15 92 Z" fill="#FDE047"/>
      </g>
    </g>

    <!-- 12-Hue Color Wheel (top-right) -->
    <g filter="url(#softShadow)">
      ${wheelSlices}
      <circle cx="${wx}" cy="${wy}" r="62" fill="#FFFFFF"/>
    </g>

    <!-- Fanned Colored Pencils (bottom-right) -->
    <g transform="translate(1610, 825)" filter="url(#softShadow)">
      ${[
        { rot: -26, col: '#FACC15' },
        { rot: -8, col: '#38BDF8' },
        { rot: 10, col: '#4ADE80' },
        { rot: 28, col: '#A855F7' },
      ]
        .map(
          (p) => `
        <g transform="rotate(${p.rot})">
          <rect x="-16" y="-175" width="32" height="285" rx="6" fill="${p.col}" stroke="#FFFFFF" stroke-width="4"/>
          <polygon points="-16,-175 16,-175 0,-232" fill="#FDE68A"/>
          <polygon points="-6,-212 6,-212 0,-232" fill="${p.col}"/>
        </g>`
        )
        .join('')}
    </g>
  `;
  return wrapSvg('ART', content);
}

// =========================================================================
// 8. SOCIAL STUDIES — Teal (#0FA3A3): Terrestrial Globe with accurate
//    continents (NO political borders/flags), Compass Rose, Old Map Scroll,
//    Hourglass, Classical Column, Historical Timeline
// =========================================================================
function buildSocialSvg() {
  const content = `
    <!-- Tilted Terrestrial Globe with accurate continents (left-center hero, NO borders/flags) -->
    <g transform="translate(490, 535)" filter="url(#softShadow)">
      <!-- Brass Stand & Meridian Arc -->
      <path d="M-125 320 L125 320 L95 275 L-95 275 Z" fill="#B45309"/>
      <rect x="-18" y="230" width="36" height="52" fill="#D97706"/>
      <path d="M-75,-275 A285,285 0 1,1 75,275" fill="none" stroke="#FBBF24" stroke-width="20" stroke-linecap="round"/>

      <!-- Ocean Sphere -->
      <clipPath id="globeClip">
        <circle cx="0" cy="0" r="248"/>
      </clipPath>
      <circle cx="0" cy="0" r="248" fill="#0284C7" stroke="#FFFFFF" stroke-width="10"/>
      <!-- Latitude / Longitude subtle graticule -->
      <g clip-path="url(#globeClip)" stroke="#BAE6FD" stroke-opacity="0.3" stroke-width="3" fill="none">
        <ellipse cx="0" cy="0" rx="248" ry="84"/>
        <ellipse cx="0" cy="0" rx="248" ry="170"/>
        <ellipse cx="0" cy="0" rx="115" ry="248"/>
        <line x1="-248" y1="0" x2="248" y2="0"/>
        <line x1="0" y1="-248" x2="0" y2="248"/>
      </g>
      <!-- Accurate Continent Shapes (Americas + Europe/Africa/West Asia) -->
      <g clip-path="url(#globeClip)" fill="#4ADE80" stroke="#15803D" stroke-width="4" stroke-linejoin="round">
        <!-- North America -->
        <path d="M-215,-165 C-170,-195 -105,-185 -78,-145 C-68,-110 -102,-78 -118,-52 C-128,-25 -112,-5 -95,12 C-122,10 -145,-12 -162,-38 C-192,-58 -225,-105 -215,-165 Z"/>
        <!-- South America -->
        <path d="M-92,25 C-62,28 -30,58 -26,98 C-24,148 -58,205 -86,225 C-102,195 -96,145 -114,108 C-126,75 -118,38 -92,25 Z"/>
        <!-- Europe -->
        <path d="M22,-175 C58,-192 118,-184 148,-152 C142,-115 112,-96 72,-92 C42,-90 18,-114 22,-175 Z"/>
        <!-- Africa -->
        <path d="M28,-74 C82,-82 138,-68 158,-28 C178,12 162,48 134,92 C112,132 102,188 76,198 C48,185 42,128 32,78 C8,48 -6,12 28,-74 Z"/>
        <!-- Arabia & Western Asia -->
        <path d="M148,-148 C205,-152 248,-112 248,-36 C215,-22 178,-35 162,-68 C148,-95 135,-122 148,-148 Z"/>
      </g>
      <!-- Specular sphere highlight -->
      <ellipse cx="-82" cy="-98" rx="68" ry="38" transform="rotate(-32 -82 -98)" fill="#FFFFFF" opacity="0.22"/>
    </g>

    <!-- Ornate 8-Point Compass Rose (top-center-right) -->
    <g transform="translate(1150, 260)" filter="url(#softShadow)">
      <circle cx="0" cy="0" r="158" fill="#FFFFFF" fill-opacity="0.14" stroke="#FEF3C7" stroke-width="6"/>
      <circle cx="0" cy="0" r="134" fill="none" stroke="#FEF3C7" stroke-width="3" stroke-dasharray="6 8"/>
      <!-- Minor diagonal points -->
      <polygon points="0,-105 24,-24 105,0 24,24 0,105 -24,24 -105,0 -24,-24" fill="#FDE68A" transform="rotate(45)"/>
      <!-- Major cardinal points -->
      <polygon points="0,-148 28,-28 148,0 28,28 0,148 -28,28 -148,0 -28,-28" fill="#FFFFFF" stroke="#0F172A" stroke-width="4"/>
      <polygon points="0,-148 0,0 -28,-28" fill="#F59E0B"/>
      <polygon points="148,0 0,0 28,-28" fill="#F59E0B"/>
      <polygon points="0,148 0,0 28,28" fill="#F59E0B"/>
      <polygon points="-148,0 0,0 -28,28" fill="#F59E0B"/>
      <circle cx="0" cy="0" r="18" fill="#0F172A" stroke="#FEF3C7" stroke-width="4"/>
    </g>

    <!-- Fluted Classical Historical Column (far right) -->
    <g transform="translate(1660, 445)" filter="url(#softShadow)">
      <!-- Ionic capital with volutes -->
      <rect x="-112" y="-275" width="224" height="32" rx="8" fill="#FFFBEB"/>
      <circle cx="-92" cy="-228" r="28" fill="#FEF3C7" stroke="#92400E" stroke-width="6"/>
      <circle cx="92" cy="-228" r="28" fill="#FEF3C7" stroke="#92400E" stroke-width="6"/>
      <rect x="-86" y="-244" width="172" height="36" fill="#FEF3C7"/>
      <!-- Fluted shaft -->
      <rect x="-72" y="-208" width="144" height="430" fill="#FFFBEB" stroke="#D97706" stroke-width="5"/>
      <g stroke="#CBD5E1" stroke-width="8" stroke-linecap="round">
        <line x1="-42" y1="-186" x2="-42" y2="202"/>
        <line x1="-14" y1="-186" x2="-14" y2="202"/>
        <line x1="14" y1="-186" x2="14" y2="202"/>
        <line x1="42" y1="-186" x2="42" y2="202"/>
      </g>
      <!-- Plinth base -->
      <rect x="-102" y="220" width="204" height="32" rx="8" fill="#FEF3C7"/>
      <rect x="-120" y="250" width="240" height="36" rx="10" fill="#D97706"/>
    </g>

    <!-- Antique Map Scroll (center) -->
    <g transform="translate(1070, 625)" filter="url(#softShadow)">
      <rect x="-185" y="-108" width="370" height="216" rx="14" fill="#FEF3C7" stroke="#B45309" stroke-width="7"/>
      <!-- Rolled wooden ends -->
      <rect x="-208" y="-128" width="36" height="256" rx="18" fill="#B45309" stroke="#FEF3C7" stroke-width="4"/>
      <rect x="172" y="-128" width="36" height="256" rx="18" fill="#B45309" stroke="#FEF3C7" stroke-width="4"/>
      <!-- Dotted exploration route & landforms -->
      <path d="M-128,44 C-65,-52 20,45 112,-38" fill="none" stroke="#DC2626" stroke-width="7" stroke-dasharray="14 10" stroke-linecap="round"/>
      <path d="M-132,-52 L-100,-20 M-100,-52 L-132,-20" stroke="#92400E" stroke-width="7" stroke-linecap="round"/>
      <circle cx="116" cy="-42" r="14" fill="#DC2626"/>
    </g>

    <!-- Sand Hourglass (between scroll and column) -->
    <g transform="translate(1415, 620)" filter="url(#softShadow)">
      <rect x="-72" y="-135" width="144" height="22" rx="10" fill="#78350F"/>
      <rect x="-72" y="113" width="144" height="22" rx="10" fill="#78350F"/>
      <path d="M-54 -113 L54 -113 C54 -40 14 -12 0 0 C-14 -12 -54 -40 -54 -113 Z" fill="#FFFFFF" fill-opacity="0.32" stroke="#FFFFFF" stroke-width="6"/>
      <path d="M-54 113 L54 113 C54 40 14 12 0 0 C-14 12 -54 40 -54 113 Z" fill="#FFFFFF" fill-opacity="0.32" stroke="#FFFFFF" stroke-width="6"/>
      <!-- Golden sand -->
      <path d="M-36 -66 L36 -66 C28 -30 8 -10 0 -2 C-8 -10 -28 -30 -36 -66 Z" fill="#FBBF24"/>
      <path d="M-44 106 L44 106 L0 48 Z" fill="#F59E0B"/>
      <line x1="0" y1="0" x2="0" y2="54" stroke="#FDE047" stroke-width="5" stroke-dasharray="6 5"/>
    </g>

    <!-- Historical Timeline Bar (bottom) -->
    <g transform="translate(880, 930)" filter="url(#softShadow)">
      <line x1="0" y1="0" x2="860" y2="0" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      <polygon points="885,0 852,-18 852,18" fill="#FFFFFF"/>
      ${[80, 290, 510, 730]
        .map(
          (tx, i) => `
        <circle cx="${tx}" cy="0" r="20" fill="${['#FDE047', '#4ADE80', '#38BDF8', '#FB7185'][i]}" stroke="#FFFFFF" stroke-width="6"/>
        <line x1="${tx}" y1="-22" x2="${tx}" y2="-54" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="5 5"/>
      `
        )
        .join('')}
    </g>
  `;
  return wrapSvg('SOCIAL', content);
}

// =========================================================================
// 9. PHYSICAL EDUCATION — Red (#E03131): Accurate Pentagon/Hexagon Football,
//    Generic Brand-Free Running Shoe, Stopwatch, Whistle, Gold Medal, Basketball
// =========================================================================
function buildPeSvg() {
  // Accurate soccer ball center pentagon + 5 seams + 5 outer pentagons clipped to sphere
  const sx = 470, sy = 560, sr = 235;
  const innerR = 72;
  const innerPts = Array.from({ length: 5 }, (_, i) => {
    const a = ((i * 72 - 90) * Math.PI) / 180;
    return [sx + innerR * Math.cos(a), sy + innerR * Math.sin(a)];
  });
  const seamLines = innerPts
    .map((p, i) => {
      const a = ((i * 72 - 90) * Math.PI) / 180;
      const ox = sx + 168 * Math.cos(a);
      const oy = sy + 168 * Math.sin(a);
      const aL = a - 0.34, aR = a + 0.34;
      const pxL = sx + 228 * Math.cos(aL), pyL = sy + 228 * Math.sin(aL);
      const pxR = sx + 228 * Math.cos(aR), pyR = sy + 228 * Math.sin(aR);
      const pxOut = sx + 258 * Math.cos(a), pyOut = sy + 258 * Math.sin(a);
      return `
        <line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${ox.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="#1E293B" stroke-width="9"/>
        <polygon points="${ox.toFixed(1)},${oy.toFixed(1)} ${pxL.toFixed(1)},${pyL.toFixed(1)} ${pxOut.toFixed(1)},${pyOut.toFixed(1)} ${pxR.toFixed(1)},${pyR.toFixed(1)}" fill="#0F172A"/>
      `;
    })
    .join('');

  const content = `
    <!-- Classic Football / Soccer Ball (exact pentagon/hexagon pattern, left hero) -->
    <g filter="url(#softShadow)">
      <clipPath id="soccerClip">
        <circle cx="${sx}" cy="${sy}" r="${sr}"/>
      </clipPath>
      <circle cx="${sx}" cy="${sy}" r="${sr}" fill="#FFFFFF" stroke="#0F172A" stroke-width="10"/>
      <g clip-path="url(#soccerClip)">
        ${seamLines}
        <polygon points="${innerPts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="#0F172A"/>
        <circle cx="${sx - 75}" cy="${sy - 85}" r="85" fill="#FFFFFF" opacity="0.22"/>
      </g>
    </g>

    <!-- Generic Brand-Free Athletic Running Shoe (center-right foreground) -->
    <g transform="translate(1110, 740) rotate(-8)" filter="url(#softShadow)">
      <!-- Cushioned midsole -->
      <path d="M-240,65 C-240,95 -200,118 -130,118 L215,118 C258,118 278,86 258,58 C230,38 140,42 -240,65 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="7"/>
      <path d="M-228,108 L235,108 C242,118 228,128 205,128 L-150,128 C-205,128 -232,120 -228,108 Z" fill="#1E293B"/>
      <!-- Breathable mesh upper (zero brand logo) -->
      <path d="M-230,66 L-198,-68 C-165,-78 -135,-36 -82,-36 C-30,-36 12,-96 36,-96 L175,18 C215,26 250,38 258,58 L-230,66 Z" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="8" stroke-linejoin="round"/>
      <!-- Heel collar -->
      <path d="M-198,-68 C-165,-78 -135,-36 -82,-36 L-110,10 L-214,8 Z" fill="#0369A1"/>
      <!-- Laces -->
      <g stroke="#FFFFFF" stroke-width="9" stroke-linecap="round">
        <line x1="20" y1="-58" x2="62" y2="-40"/>
        <line x1="48" y1="-34" x2="90" y2="-16"/>
        <line x1="78" y1="-10" x2="120" y2="8"/>
      </g>
    </g>

    <!-- Silver Stopwatch (top-center) -->
    <g transform="translate(1065, 295)" filter="url(#softShadow)">
      <rect x="-26" y="-175" width="52" height="32" rx="10" fill="#CBD5E1" stroke="#334155" stroke-width="6"/>
      <rect x="78" y="-138" width="32" height="36" rx="8" transform="rotate(35 94 -120)" fill="#FACC15" stroke="#334155" stroke-width="5"/>
      <circle cx="0" cy="0" r="138" fill="#E2E8F0" stroke="#1E293B" stroke-width="10"/>
      <circle cx="0" cy="0" r="114" fill="#FFFFFF"/>
      ${Array.from({ length: 12 }, (_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        return `<line x1="${(Math.cos(a) * 90).toFixed(1)}" y1="${(Math.sin(a) * 90).toFixed(1)}" x2="${(Math.cos(a) * 104).toFixed(1)}" y2="${(Math.sin(a) * 104).toFixed(1)}" stroke="#334155" stroke-width="${i % 3 === 0 ? 6 : 3}" stroke-linecap="round"/>`;
      }).join('')}
      <!-- Stopwatch hands -->
      <line x1="0" y1="0" x2="0" y2="-76" stroke="#1E293B" stroke-width="8" stroke-linecap="round"/>
      <line x1="0" y1="0" x2="54" y2="-38" stroke="#EF4444" stroke-width="6" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="12" fill="#EF4444"/>
    </g>

    <!-- Referee Whistle (top-right) -->
    <g transform="translate(1545, 250) rotate(-14)" filter="url(#softShadow)">
      <path d="M-135,-16 L24,-16 L70,-58 C128,-58 168,-12 168,46 C168,104 122,148 64,148 C14,148 -28,112 -36,64 L-135,44 Z"
            fill="#F8FAFC" stroke="#1E293B" stroke-width="9" stroke-linejoin="round"/>
      <circle cx="64" cy="46" r="36" fill="#CBD5E1" stroke="#334155" stroke-width="6"/>
      <circle cx="152" cy="12" r="24" fill="none" stroke="#FDE047" stroke-width="8"/>
    </g>

    <!-- Gold Medal with Ribbon (bottom-left-center) -->
    <g transform="translate(755, 865)" filter="url(#softShadow)">
      <polygon points="-58,-152 -10,-152 14,-20 -34,-20" fill="#2563EB"/>
      <polygon points="58,-152 10,-152 -14,-20 34,-20" fill="#1D4ED8"/>
      <circle cx="0" cy="48" r="82" fill="#FACC15" stroke="#FFFFFF" stroke-width="8"/>
      <circle cx="0" cy="48" r="62" fill="#EAB308"/>
      <polygon points="0,4 13,34 46,38 22,60 28,92 0,76 -28,92 -22,60 -46,38 -13,34" fill="#FEF9C3"/>
    </g>

    <!-- Ribbed Basketball (bottom-right) -->
    <g transform="translate(1610, 745)" filter="url(#softShadow)">
      <clipPath id="bballClip">
        <circle cx="0" cy="0" r="165"/>
      </clipPath>
      <circle cx="0" cy="0" r="165" fill="#F97316" stroke="#7C2D12" stroke-width="9"/>
      <g clip-path="url(#bballClip)" fill="none" stroke="#431407" stroke-width="8">
        <line x1="-165" y1="0" x2="165" y2="0"/>
        <line x1="0" y1="-165" x2="0" y2="165"/>
        <path d="M-120,-130 Q-28,0 -120,130"/>
        <path d="M120,-130 Q28,0 120,130"/>
      </g>
    </g>
  `;
  return wrapSvg('PE', content);
}

// =========================================================================
// 10. ENGLISH — Deep Blue (#2230B8): Open Dictionary showing "Aa",
//     Alphabet Blocks A B C, Speech Bubbles, Pencil, Big Ben Tower
// =========================================================================
function buildEnglishSvg() {
  const content = `
    <!-- Big Ben / Elizabeth Tower Architectural Silhouette (right background) -->
    <g transform="translate(1585, 570)" filter="url(#softShadow)">
      <!-- Spire -->
      <polygon points="0,-465 -72,-280 72,-280" fill="#1E293B" stroke="#93C5FD" stroke-width="5"/>
      <!-- Belfry & Clock Section -->
      <rect x="-86" y="-280" width="172" height="215" fill="#FDE68A" stroke="#1E293B" stroke-width="7"/>
      <!-- Clock Face -->
      <circle cx="0" cy="-170" r="64" fill="#FFFFFF" stroke="#1E293B" stroke-width="8"/>
      <circle cx="0" cy="-170" r="52" fill="none" stroke="#D97706" stroke-width="3" stroke-dasharray="5 7"/>
      <line x1="0" y1="-170" x2="0" y2="-212" stroke="#0F172A" stroke-width="6" stroke-linecap="round"/>
      <line x1="0" y1="-170" x2="32" y2="-156" stroke="#0F172A" stroke-width="6" stroke-linecap="round"/>
      <!-- Tower Shaft -->
      <rect x="-78" y="-65" width="156" height="535" fill="#F59E0B" stroke="#1E293B" stroke-width="7"/>
      <g stroke="#78350F" stroke-width="5" opacity="0.55">
        <line x1="-44" y1="-40" x2="-44" y2="440"/>
        <line x1="-15" y1="-40" x2="-15" y2="440"/>
        <line x1="15" y1="-40" x2="15" y2="440"/>
        <line x1="44" y1="-40" x2="44" y2="440"/>
      </g>
    </g>

    <!-- Open Hardcover Dictionary showing "Aa" (center-left hero) -->
    <g transform="translate(650, 485)" filter="url(#softShadow)">
      <rect x="-390" y="-200" width="780" height="400" rx="26" fill="#0F172A" stroke="#60A5FA" stroke-width="6"/>
      <path d="M-364 -174 C-230 -208 -85 -202 0 -152 L0 174 C-85 130 -230 132 -364 166 Z" fill="#FFFFFF"/>
      <path d="M364 -174 C230 -208 85 -202 0 -152 L0 174 C85 130 230 132 364 166 Z" fill="#F1F5F9"/>
      <line x1="0" y1="-152" x2="0" y2="174" stroke="#94A3B8" stroke-width="6"/>
      <!-- Crisp "Aa" typography on left page -->
      <text x="-182" y="34" text-anchor="middle" font-family="DejaVu Serif, Georgia, serif" font-size="168" font-weight="800" fill="#1E3A8A">Aa</text>
      <!-- Dictionary entry bars on right page -->
      <g fill="#64748B">
        <rect x="44" y="-110" width="145" height="22" rx="8" fill="#2563EB"/>
        <rect x="44" y="-68" width="265" height="14" rx="7"/>
        <rect x="44" y="-38" width="245" height="14" rx="7"/>
        <rect x="44" y="-8" width="215" height="14" rx="7"/>
        <rect x="44" y="42" width="125" height="22" rx="8" fill="#E11D48"/>
        <rect x="44" y="84" width="260" height="14" rx="7"/>
        <rect x="44" y="114" width="195" height="14" rx="7"/>
      </g>
    </g>

    <!-- Colorful Alphabet Blocks A B C (bottom-left foreground) -->
    <g filter="url(#softShadow)" font-family="DejaVu Sans, sans-serif" font-weight="800">
      <!-- Block A -->
      <g transform="translate(210, 745) rotate(-8)">
        <rect width="165" height="165" rx="24" fill="#F43F5E" stroke="#FFFFFF" stroke-width="7"/>
        <rect x="16" y="16" width="133" height="133" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="4"/>
        <text x="82" y="114" text-anchor="middle" font-size="94" fill="#FFFFFF">A</text>
      </g>
      <!-- Block B -->
      <g transform="translate(415, 765) rotate(6)">
        <rect width="165" height="165" rx="24" fill="#FBBF24" stroke="#FFFFFF" stroke-width="7"/>
        <rect x="16" y="16" width="133" height="133" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="4"/>
        <text x="82" y="114" text-anchor="middle" font-size="94" fill="#1E1B4B">B</text>
      </g>
      <!-- Block C -->
      <g transform="translate(615, 738) rotate(-5)">
        <rect width="165" height="165" rx="24" fill="#34D399" stroke="#FFFFFF" stroke-width="7"/>
        <rect x="16" y="16" width="133" height="133" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="4"/>
        <text x="82" y="114" text-anchor="middle" font-size="94" fill="#064E3B">C</text>
      </g>
    </g>

    <!-- Speech Bubbles (top-center) -->
    <g filter="url(#softShadow)">
      <path d="M1025 135 H1295 Q1335 135 1335 175 V260 Q1335 300 1295 300 H1145 L1085 352 V300 H1025 Q985 300 985 260 V175 Q985 135 1025 135 Z"
            fill="#FFFFFF"/>
      <circle cx="1105" cy="218" r="14" fill="#2230B8"/>
      <circle cx="1160" cy="218" r="14" fill="#3B82F6"/>
      <circle cx="1215" cy="218" r="14" fill="#60A5FA"/>

      <path d="M1175 365 H1395 Q1430 365 1430 400 V468 Q1430 503 1395 503 H1350 V548 L1295 503 H1175 Q1140 503 1140 468 V400 Q1140 365 1175 365 Z"
            fill="#FDE047"/>
      <rect x="1188" y="418" width="192" height="14" rx="7" fill="#1E3A8A"/>
      <rect x="1188" y="448" width="132" height="14" rx="7" fill="#1E3A8A" opacity="0.7"/>
    </g>

    <!-- Angled Yellow Graphite Pencil (center-bottom) -->
    <g transform="translate(1150, 815) rotate(-26)" filter="url(#softShadow)">
      <rect x="-210" y="-24" width="340" height="48" rx="8" fill="#FACC15" stroke="#FFFFFF" stroke-width="5"/>
      <rect x="-210" y="-8" width="340" height="16" fill="#EAB308"/>
      <!-- Eraser & ferrule -->
      <rect x="-252" y="-24" width="44" height="48" rx="10" fill="#FB7185" stroke="#FFFFFF" stroke-width="4"/>
      <rect x="-218" y="-24" width="24" height="48" fill="#CBD5E1"/>
      <!-- Wood cone & graphite tip -->
      <polygon points="130,-24 130,24 218,0" fill="#FDE68A"/>
      <polygon points="186,-9 186,9 218,0" fill="#0F172A"/>
    </g>
  `;
  return wrapSvg('ENGLISH', content);
}

// =========================================================================
// 11. FRENCH — Chartreuse (#B7D63A): Eiffel Tower, Croissant & Baguette,
//     Beret, Speech Bubble, Blue-White-Red Tricolor Ribbons, Fleur-de-lis
// =========================================================================
function buildFrenchSvg() {
  const content = `
    <!-- Flowing Blue-White-Red Tricolor Decorative Ribbon across background -->
    <g opacity="0.9">
      <path d="M-40 245 C420 95 960 390 1960 155" fill="none" stroke="#1D4ED8" stroke-width="34"/>
      <path d="M-40 279 C420 129 960 424 1960 189" fill="none" stroke="#FFFFFF" stroke-width="34"/>
      <path d="M-40 313 C420 163 960 458 1960 223" fill="none" stroke="#DC2626" stroke-width="34"/>
    </g>

    <!-- Eiffel Tower Lattice Silhouette (left-center hero) -->
    <g transform="translate(495, 965)" filter="url(#softShadow)">
      <!-- Main curved tower legs -->
      <path d="M-235,0 C-128,-220 -58,-470 -26,-780 L26,-780 C58,-470 128,-220 235,0 L145,0 C112,-95 62,-160 0,-160 C-62,-160 -112,-95 -145,0 Z"
            fill="#1E293B" stroke="#FFFFFF" stroke-width="8" stroke-linejoin="round"/>
      <!-- Inner lattice cutouts -->
      <polygon points="-66,-285 66,-285 38,-480 -38,-480" fill="#9EB92A" stroke="#FFFFFF" stroke-width="5"/>
      <polygon points="-24,-540 24,-540 12,-735 -12,-735" fill="#9EB92A" stroke="#FFFFFF" stroke-width="4"/>
      <!-- Observation Decks -->
      <rect x="-158" y="-288" width="316" height="32" rx="10" fill="#0F172A" stroke="#FFFFFF" stroke-width="5"/>
      <rect x="-92" y="-510" width="184" height="28" rx="9" fill="#0F172A" stroke="#FFFFFF" stroke-width="5"/>
      <!-- Summit & Antenna -->
      <rect x="-38" y="-805" width="76" height="28" rx="8" fill="#0F172A"/>
      <line x1="0" y1="-805" x2="0" y2="-880" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      <!-- Cross truss lines -->
      <g stroke="#FFFFFF" stroke-width="5" opacity="0.85">
        <line x1="-112" y1="-195" x2="112" y2="-195"/>
        <line x1="-54" y1="-390" x2="54" y2="-390"/>
      </g>
    </g>

    <!-- Classic Navy French Beret (top-center) -->
    <g transform="translate(1070, 350) rotate(-12)" filter="url(#softShadow)">
      <path d="M-168,30 C-175,-62 -55,-118 85,-96 C190,-80 202,-8 148,46 C85,78 -98,74 -168,30 Z"
            fill="#1E3A8A" stroke="#FFFFFF" stroke-width="8"/>
      <path d="M-125,42 C-45,70 72,68 128,44 L112,72 C48,92 -55,92 -112,68 Z" fill="#0F172A"/>
      <!-- Beret stem (cabillou) -->
      <path d="M12,-96 Q24,-134 44,-128" fill="none" stroke="#1E3A8A" stroke-width="14" stroke-linecap="round"/>
    </g>

    <!-- Golden Flaky Croissant (center-right foreground) -->
    <g transform="translate(1165, 760)" filter="url(#softShadow)">
      <path d="M-210,75 C-198,-60 -90,-138 0,-138 C90,-138 198,-60 210,75 C160,115 108,82 88,36 C64,-12 -64,-12 -88,36 C-108,82 -160,115 -210,75 Z"
            fill="#F59E0B" stroke="#78350F" stroke-width="9" stroke-linejoin="round"/>
      <!-- Layered pastry folds -->
      <path d="M-64,-126 C-78,-55 -68,10 -52,22" fill="none" stroke="#92400E" stroke-width="10" stroke-linecap="round"/>
      <path d="M64,-126 C78,-55 68,10 52,22" fill="none" stroke="#92400E" stroke-width="10" stroke-linecap="round"/>
      <path d="M-136,-76 C-122,-18 -114,22 -96,42" fill="none" stroke="#92400E" stroke-width="9" stroke-linecap="round"/>
      <path d="M136,-76 C122,-18 114,22 96,42" fill="none" stroke="#92400E" stroke-width="9" stroke-linecap="round"/>
      <!-- Golden glaze highlight -->
      <path d="M-38,-96 Q0,-116 38,-96" fill="none" stroke="#FEF3C7" stroke-width="12" stroke-linecap="round"/>
    </g>

    <!-- Crusty Scored French Baguette (far right diagonal) -->
    <g transform="translate(1625, 725) rotate(-42)" filter="url(#softShadow)">
      <rect x="-255" y="-54" width="510" height="108" rx="54" fill="#D97706" stroke="#78350F" stroke-width="9"/>
      <g stroke="#FEF3C7" stroke-width="10" stroke-linecap="round">
        <line x1="-175" y1="-28" x2="-115" y2="28"/>
        <line x1="-80" y1="-28" x2="-20" y2="28"/>
        <line x1="15" y1="-28" x2="75" y2="28"/>
        <line x1="110" y1="-28" x2="170" y2="28"/>
      </g>
    </g>

    <!-- Crisp Speech Bubble & Golden Fleur-de-lis (top-right) -->
    <g filter="url(#softShadow)">
      <path d="M1420 118 H1680 Q1720 118 1720 158 V248 Q1720 288 1680 288 H1545 L1485 344 V288 H1420 Q1380 288 1380 248 V158 Q1380 118 1420 118 Z"
            fill="#FFFFFF"/>
      <circle cx="1495" cy="203" r="14" fill="#1D4ED8"/>
      <circle cx="1550" cy="203" r="14" fill="#94A3B8"/>
      <circle cx="1605" cy="203" r="14" fill="#DC2626"/>
    </g>

    <!-- Ornate Golden Fleur-de-lis -->
    <g transform="translate(880, 770) scale(0.95)" filter="url(#softShadow)" fill="#FEF08A" stroke="#4D7C0F" stroke-width="6">
      <!-- Center petal -->
      <path d="M0,-145 C36,-85 40,-15 18,45 L-18,45 C-40,-15 -36,-85 0,-145 Z"/>
      <!-- Left curved petal -->
      <path d="M-20,38 C-58,-25 -115,-45 -105,12 C-96,52 -46,56 -24,48 Z"/>
      <!-- Right curved petal -->
      <path d="M20,38 C58,-25 115,-45 105,12 C96,52 46,56 24,48 Z"/>
      <!-- Horizontal band & base -->
      <rect x="-56" y="34" width="112" height="22" rx="11" fill="#F59E0B"/>
      <path d="M-26,56 L26,56 L0,112 Z"/>
    </g>
  `;
  return wrapSvg('FRENCH', content);
}

// =========================================================================
// 12. ETHICS — Burgundy (#8E1F4B): Balanced Golden Justice Scale,
//     Heart Cradled in Open Hands, Handshake, Helping Hand, Growing Sapling
// =========================================================================
function buildEthicsSvg() {
  const content = `
    <!-- Classical Golden Balance Scale in perfect equilibrium (center hero) -->
    <g transform="translate(960, 560)" filter="url(#softShadow)">
      <!-- Pedestal & Pillar -->
      <path d="M-145 365 L145 365 L105 315 L-105 315 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="6"/>
      <rect x="-20" y="-295" width="40" height="615" rx="16" fill="#FBBF24" stroke="#FEF3C7" stroke-width="5"/>
      <circle cx="0" cy="-315" r="32" fill="#FEF08A"/>
      <!-- Level Balance Beam -->
      <rect x="-325" y="-250" width="650" height="26" rx="13" fill="#FDE047" stroke="#92400E" stroke-width="5"/>
      <!-- Left Pan -->
      <line x1="-290" y1="-224" x2="-365" y2="12" stroke="#FEF3C7" stroke-width="6"/>
      <line x1="-290" y1="-224" x2="-215" y2="12" stroke="#FEF3C7" stroke-width="6"/>
      <path d="M-385,12 L-195,12 C-205,72 -245,98 -290,98 C-335,98 -375,72 -385,12 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="6"/>
      <!-- Right Pan -->
      <line x1="290" y1="-224" x2="215" y2="12" stroke="#FEF3C7" stroke-width="6"/>
      <line x1="290" y1="-224" x2="365" y2="12" stroke="#FEF3C7" stroke-width="6"/>
      <path d="M195,12 L385,12 C375,72 335,98 290,98 C245,98 205,72 195,12 Z" fill="#F59E0B" stroke="#FEF3C7" stroke-width="6"/>
    </g>

    <!-- Warm Glowing Heart Cradled in Open Hands (left) -->
    <g transform="translate(360, 580)" filter="url(#softShadow)">
      <!-- Heart -->
      <path d="M0,18 C-10,-48 -115,-72 -115,12 C-115,82 -25,132 0,165 C25,132 115,82 115,12 C115,-72 10,-48 0,18 Z"
            fill="#FB7185" stroke="#FFFFFF" stroke-width="8"/>
      <circle cx="-46" cy="-10" r="18" fill="#FFFFFF" opacity="0.35"/>
      <!-- Left & Right Cradling Open Hands -->
      <path d="M-215,102 C-190,175 -112,248 -28,255 L-28,205 C-92,196 -142,150 -168,92 C-178,70 -224,78 -215,102 Z"
            fill="#FEF3C7" stroke="#92400E" stroke-width="6"/>
      <path d="M215,102 C190,175 112,248 28,255 L28,205 C92,196 142,150 168,92 C178,70 224,78 215,102 Z"
            fill="#FEF3C7" stroke="#92400E" stroke-width="6"/>
    </g>

    <!-- Friendly Handshake Emblem (top-right) -->
    <g transform="translate(1545, 290)" filter="url(#softShadow)">
      <circle cx="0" cy="0" r="162" fill="#FFFFFF" fill-opacity="0.16" stroke="#FEF3C7" stroke-width="6"/>
      <!-- Left arm & cuff -->
      <rect x="-148" y="-36" width="66" height="72" rx="14" fill="#38BDF8" stroke="#FFFFFF" stroke-width="4"/>
      <!-- Right arm & cuff -->
      <rect x="82" y="-36" width="66" height="72" rx="14" fill="#FBBF24" stroke="#FFFFFF" stroke-width="4"/>
      <!-- Clasped hands -->
      <path d="M-86,-22 L-16,-42 C10,-48 44,-30 82,-18 L82,28 C44,48 -6,58 -48,42 L-86,24 Z" fill="#FEF3C7" stroke="#78350F" stroke-width="6"/>
      <line x1="-22" y1="8" x2="26" y2="34" stroke="#B45309" stroke-width="6" stroke-linecap="round"/>
      <line x1="-4" y1="-8" x2="44" y2="18" stroke="#B45309" stroke-width="6" stroke-linecap="round"/>
      <line x1="16" y1="-22" x2="60" y2="2" stroke="#B45309" stroke-width="6" stroke-linecap="round"/>
    </g>

    <!-- Growing Green Sapling (good values) + Helping Hand (bottom-right) -->
    <g transform="translate(1555, 780)" filter="url(#softShadow)">
      <!-- Rich soil mound -->
      <path d="M-165,135 C-120,62 120,62 165,135 Z" fill="#451A03" stroke="#FDE68A" stroke-width="5"/>
      <!-- Stem -->
      <path d="M0,90 Q-10,-45 4,-165" fill="none" stroke="#4ADE80" stroke-width="18" stroke-linecap="round"/>
      <!-- Fresh leaves -->
      <path d="M0,-28 C-98,-40 -138,-115 -78,-148 C-25,-175 4,-96 0,-28 Z" fill="#4ADE80" stroke="#14532D" stroke-width="6"/>
      <path d="M4,-68 C102,-88 148,-165 88,-198 C35,-225 0,-138 4,-68 Z" fill="#22C55E" stroke="#14532D" stroke-width="6"/>
      <!-- Small bud -->
      <path d="M4,-165 C-26,-215 34,-215 4,-165 Z" fill="#A3E635"/>
    </g>
  `;
  return wrapSvg('ETHICS', content);
}

// =========================================================================
// 13. COMPUTER — Slate Gray (#475569): Modern Laptop showing </>,
//     Circuit Board PCB, CPU Microchip, Keyboard & Mouse, Binary 0101
// =========================================================================
function buildComputerSvg() {
  const cpuPins = Array.from({ length: 6 }, (_, i) => {
    const o = -75 + i * 30;
    return `
      <rect x="${o - 5}" y="-138" width="10" height="30" rx="3" fill="#FACC15"/>
      <rect x="${o - 5}" y="108" width="10" height="30" rx="3" fill="#FACC15"/>
      <rect x="-138" y="${o - 5}" width="30" height="10" rx="3" fill="#FACC15"/>
      <rect x="108" y="${o - 5}" width="30" height="10" rx="3" fill="#FACC15"/>
    `;
  }).join('');

  const keyCols = Array.from({ length: 10 }, (_, c) =>
    Array.from({ length: 3 }, (_, r) => `<rect x="${-195 + c * 39}" y="${-48 + r * 32}" width="31" height="22" rx="5" fill="#E2E8F0"/>`).join('')
  ).join('');

  const content = `
    <!-- Binary 0101 subtle columns in background -->
    <g font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="34" font-weight="700" fill="#38BDF8" opacity="0.2">
      <text x="110" y="130">0101 1010</text>
      <text x="110" y="185">1100 0101</text>
      <text x="1480" y="140">0101 0011</text>
      <text x="1480" y="195">1010 0101</text>
      <text x="1480" y="250">0101 1101</text>
    </g>

    <!-- PCB Circuit Board Traces (left) -->
    <g stroke="#22D3EE" stroke-width="7" fill="none" opacity="0.65">
      <polyline points="80,440 245,440 315,510 470,510"/>
      <polyline points="80,580 195,580 265,650 470,650"/>
      <polyline points="320,240 320,380 410,470"/>
      <circle cx="80" cy="440" r="12" fill="#22D3EE"/>
      <circle cx="80" cy="580" r="12" fill="#22D3EE"/>
      <circle cx="320" cy="240" r="12" fill="#22D3EE"/>
    </g>

    <!-- CPU Microchip (left foreground) -->
    <g transform="translate(340, 610)" filter="url(#softShadow)">
      ${cpuPins}
      <rect x="-108" y="-108" width="216" height="216" rx="26" fill="#0F172A" stroke="#38BDF8" stroke-width="8"/>
      <rect x="-66" y="-66" width="132" height="132" rx="16" fill="#1E293B" stroke="#22D3EE" stroke-width="5"/>
      <text x="0" y="16" text-anchor="middle" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="44" font-weight="800" fill="#38BDF8">CPU</text>
    </g>

    <!-- Modern Open Laptop displaying </> code (center hero) -->
    <g transform="translate(1035, 455)" filter="url(#softShadow)">
      <!-- Screen lid -->
      <rect x="-320" y="-245" width="640" height="410" rx="28" fill="#0F172A" stroke="#CBD5E1" stroke-width="10"/>
      <!-- Code editor screen -->
      <rect x="-294" y="-218" width="588" height="356" rx="14" fill="#1E293B"/>
      <!-- Window traffic lights -->
      <circle cx="-262" cy="-192" r="9" fill="#EF4444"/>
      <circle cx="-234" cy="-192" r="9" fill="#FBBF24"/>
      <circle cx="-206" cy="-192" r="9" fill="#22C55E"/>
      <!-- Glowing </> code symbol -->
      <text x="0" y="-22" text-anchor="middle" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="148" font-weight="800" fill="#38BDF8">&lt;/&gt;</text>
      <!-- Syntax bars -->
      <rect x="-210" y="42" width="160" height="16" rx="8" fill="#4ADE80"/>
      <rect x="-30" y="42" width="215" height="16" rx="8" fill="#F472B6"/>
      <rect x="-150" y="76" width="290" height="16" rx="8" fill="#FDE047"/>
      <!-- Laptop aluminum deck -->
      <path d="M-385,166 L385,166 L355,212 C345,224 328,230 308,230 L-308,230 C-328,230 -345,224 -355,212 Z" fill="#E2E8F0" stroke="#94A3B8" stroke-width="5"/>
      <rect x="-65" y="166" width="130" height="14" rx="6" fill="#94A3B8"/>
    </g>

    <!-- Compact Keyboard & Wireless Mouse (bottom-right foreground) -->
    <g transform="translate(1150, 865)" filter="url(#softShadow)">
      <rect x="-220" y="-68" width="440" height="146" rx="22" fill="#1E293B" stroke="#94A3B8" stroke-width="6"/>
      ${keyCols}
      <!-- Spacebar -->
      <rect x="-110" y="46" width="220" height="20" rx="6" fill="#38BDF8"/>
    </g>

    <g transform="translate(1590, 845)" filter="url(#softShadow)">
      <rect x="-62" y="-92" width="124" height="184" rx="62" fill="#F8FAFC" stroke="#334155" stroke-width="8"/>
      <line x1="-58" y1="-10" x2="58" y2="-10" stroke="#CBD5E1" stroke-width="6"/>
      <line x1="0" y1="-92" x2="0" y2="-10" stroke="#CBD5E1" stroke-width="6"/>
      <rect x="-10" y="-58" width="20" height="36" rx="10" fill="#38BDF8"/>
    </g>
  `;
  return wrapSvg('COMPUTER', content);
}

const BUILDERS = {
  CHEMISTRY: buildChemistrySvg,
  BIOLOGY: buildBiologySvg,
  PHYSICS: buildPhysicsSvg,
  MATH: buildMathSvg,
  ARABIC: buildArabicSvg,
  ISLAMIC: buildIslamicSvg,
  ART: buildArtSvg,
  SOCIAL: buildSocialSvg,
  PE: buildPeSvg,
  ENGLISH: buildEnglishSvg,
  FRENCH: buildFrenchSvg,
  ETHICS: buildEthicsSvg,
  COMPUTER: buildComputerSvg,
};

async function run() {
  for (const [subjectId, builder] of Object.entries(BUILDERS)) {
    const slug = SUBJECT_THEMES[subjectId].slug;
    const svgBuf = Buffer.from(builder(), 'utf8');

    // Render 4K (3840x2160) WebP using 144 DPI (2x of 1920x1080)
    await sharp(svgBuf, { density: 144 })
      .resize(3840, 2160)
      .webp({ quality: 84, effort: 4 })
      .toFile(path.join(OUT_DIR, `${slug}-3840.webp`));

    // Render HD (1280x720) WebP
    await sharp(svgBuf, { density: 96 })
      .resize(1280, 720)
      .webp({ quality: 84, effort: 4 })
      .toFile(path.join(OUT_DIR, `${slug}-1280.webp`));

    // Render Mobile (640x360) WebP
    await sharp(svgBuf, { density: 72 })
      .resize(640, 360)
      .webp({ quality: 82, effort: 4 })
      .toFile(path.join(OUT_DIR, `${slug}-640.webp`));

    const meta4k = await sharp(path.join(OUT_DIR, `${slug}-3840.webp`)).metadata();
    const stat640 = fs.statSync(path.join(OUT_DIR, `${slug}-640.webp`)).size;
    const stat1280 = fs.statSync(path.join(OUT_DIR, `${slug}-1280.webp`)).size;
    const stat3840 = fs.statSync(path.join(OUT_DIR, `${slug}-3840.webp`)).size;
    console.log(
      `Generated ${slug}: ${meta4k.width}x${meta4k.height} WebP (${Math.round(stat640 / 1024)}KB / ${Math.round(stat1280 / 1024)}KB / ${Math.round(stat3840 / 1024)}KB)`
    );
  }
}

run().catch((err) => {
  console.error('Failed to generate subject banners:', err);
  process.exit(1);
});
