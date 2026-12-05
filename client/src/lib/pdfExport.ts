import { jsPDF } from 'jspdf';
import {
  DAY_LABELS,
  SCHOOL_DAYS,
  SECTION_LABELS,
  SUBJECTS,
  TIMETABLE,
  type SectionId,
  type SubjectId,
} from '@shared/timetable.js';
import { getSubjectTheme } from '@shared/subjectThemes.js';
import { pickText, type ExamItem, type TeacherEntry } from './api';

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates a crisp bilingual A4 landscape PDF of the Weekly Timetable
 * using native browser Cairo/Inter RTL+LTR canvas shaping so Arabic never garbles.
 */
export async function downloadWeeklyTimetablePdf(opts: {
  section: SectionId;
  lang: 'ar' | 'en';
  schoolName: string;
  logoUrl: string;
  teachers: TeacherEntry[];
}) {
  const { section, lang, schoolName, logoUrl, teachers } = opts;
  const isRtl = lang === 'ar';
  const W = 2480;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontFamily = isRtl ? '"Cairo", sans-serif' : '"Inter", sans-serif';

  // White A4 background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header band
  ctx.fillStyle = '#0F2147';
  drawRoundedRect(ctx, 80, 70, W - 160, 190, 28);
  ctx.fill();

  const logo = await loadImage(logoUrl);
  if (logo) {
    const lx = isRtl ? W - 260 : 120;
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx + 70, 165, 70, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logo, lx + 6, 101, 128, 128);
    ctx.restore();
  }

  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 50px ${fontFamily}`;
  const titleX = isRtl ? W - 300 : 300;
  ctx.fillText(schoolName, titleX, 148);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 32px ${fontFamily}`;
  const subtitle = isRtl
    ? `جدول الدروس الأسبوعي — الصف الثاني (${SECTION_LABELS[section].ar})`
    : `Weekly Lesson Schedule — Grade 2 (${SECTION_LABELS[section].en})`;
  ctx.fillText(subtitle, titleX, 208);

  // Teacher lookup
  const teacherMap = new Map<string, string>();
  for (const t of teachers) {
    const nm = pickText(t.teacherName, lang);
    if (nm) teacherMap.set(`${t.section}:${t.day}:${t.period}`, nm);
  }

  // Table geometry
  const tableX = 80;
  const tableY = 300;
  const tableW = W - 160;
  const periodColW = 240;
  const dayColW = (tableW - periodColW) / SCHOOL_DAYS.length;
  const headerH = 95;
  const rowH = 205;

  const daysOrdered = isRtl ? [...SCHOOL_DAYS].reverse() : [...SCHOOL_DAYS];

  // Column headers
  ctx.fillStyle = '#EFF4FF';
  drawRoundedRect(ctx, tableX, tableY, tableW, headerH, 16);
  ctx.fill();

  ctx.fillStyle = '#0F2147';
  ctx.font = `800 32px ${fontFamily}`;
  ctx.textAlign = 'center';

  const periodColX = isRtl ? tableX + tableW - periodColW : tableX;
  ctx.fillText(isRtl ? 'الحصة' : 'Period', periodColX + periodColW / 2, tableY + 60);

  daysOrdered.forEach((day, idx) => {
    const cx = isRtl
      ? tableX + idx * dayColW + dayColW / 2
      : tableX + periodColW + idx * dayColW + dayColW / 2;
    ctx.fillText(isRtl ? DAY_LABELS[day].ar : DAY_LABELS[day].en, cx, tableY + 60);
  });

  // 6 rows
  for (let period = 1; period <= 6; period++) {
    const ry = tableY + headerH + 14 + (period - 1) * (rowH + 12);

    // Period label box
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, periodColX, ry, periodColW - 10, rowH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.font = `800 34px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      isRtl ? `الحصة ${period}` : `Period ${period}`,
      periodColX + (periodColW - 10) / 2,
      ry + rowH / 2 + 12
    );

    daysOrdered.forEach((day, idx) => {
      const cellX = isRtl
        ? tableX + idx * dayColW
        : tableX + periodColW + idx * dayColW;
      const subjectId = TIMETABLE[section][day][period - 1] as SubjectId;
      const sub = SUBJECTS[subjectId];
      const theme = getSubjectTheme(subjectId, false);
      const teacher = teacherMap.get(`${section}:${day}:${period}`) || '';

      ctx.fillStyle = theme.bgSoft;
      ctx.strokeStyle = theme.main;
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, cellX + 8, ry, dayColW - 16, rowH, 18);
      ctx.fill();
      ctx.stroke();

      // Top color bar
      ctx.fillStyle = theme.main;
      drawRoundedRect(ctx, cellX + 8, ry, dayColW - 16, 18, 8);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 32px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(isRtl ? sub.ar : sub.en, cellX + dayColW / 2, ry + 105);

      if (teacher) {
        ctx.fillStyle = '#475569';
        ctx.font = `600 24px ${fontFamily}`;
        ctx.fillText(teacher.slice(0, 26), cellX + dayColW / 2, ry + 158);
      }
    });
  }

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const imgData = canvas.toDataURL('image/png', 0.95);
  pdf.addImage(imgData, 'PNG', 0, 0, 297, 210);
  pdf.save(`weekly-timetable-section-${section}.pdf`);
}

/**
 * Generates a clean bilingual A4 PDF of the Exam Schedule with school logo.
 */
export async function downloadExamSchedulePdf(opts: {
  exams: ExamItem[];
  sectionFilter: string;
  lang: 'ar' | 'en';
  schoolName: string;
  logoUrl: string;
}) {
  const { exams, sectionFilter, lang, schoolName, logoUrl } = opts;
  const isRtl = lang === 'ar';
  const W = 1754;
  const H = 2480;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontFamily = isRtl ? '"Cairo", sans-serif' : '"Inter", sans-serif';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = '#0F2147';
  drawRoundedRect(ctx, 80, 70, W - 160, 190, 28);
  ctx.fill();

  const logo = await loadImage(logoUrl);
  if (logo) {
    const lx = isRtl ? W - 260 : 120;
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx + 70, 165, 70, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logo, lx + 6, 101, 128, 128);
    ctx.restore();
  }

  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 46px ${fontFamily}`;
  const titleX = isRtl ? W - 300 : 300;
  ctx.fillText(schoolName, titleX, 148);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `600 30px ${fontFamily}`;
  const secLabel = sectionFilter
    ? SECTION_LABELS[sectionFilter as SectionId]?.[lang] || sectionFilter
    : isRtl
      ? 'جميع الشعب (أ، ب، ج)'
      : 'All Sections (A, B, C)';
  ctx.fillText(
    isRtl ? `جدول الامتحانات — ${secLabel}` : `Exam Schedule — ${secLabel}`,
    titleX,
    208
  );

  // Table rows
  const startY = 310;
  const rowH = 128;
  const maxRows = Math.min(exams.length, 15);

  if (maxRows === 0) {
    ctx.fillStyle = '#475569';
    ctx.font = `700 36px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      isRtl ? 'لا توجد امتحانات مجدولة حالياً.' : 'No exams scheduled yet.',
      W / 2,
      startY + 120
    );
  } else {
    for (let i = 0; i < maxRows; i++) {
      const ex = exams[i];
      const sub = SUBJECTS[ex.subjectId];
      const theme = getSubjectTheme(ex.subjectId, false);
      const y = startY + i * (rowH + 16);

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = theme.main;
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 80, y, W - 160, rowH, 20);
      ctx.fill();
      ctx.stroke();

      // Side color bar
      ctx.fillStyle = theme.main;
      const barX = isRtl ? W - 98 : 80;
      drawRoundedRect(ctx, barX, y, 18, rowH, 8);
      ctx.fill();

      const textX = isRtl ? W - 130 : 130;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0F172A';
      ctx.font = `800 34px ${fontFamily}`;
      const titleLine = `${sub ? (isRtl ? sub.ar : sub.en) : ex.subjectId}   ·   ${ex.date}${ex.time ? ` (${ex.time})` : ''}`;
      ctx.fillText(titleLine, textX, y + 54);

      ctx.fillStyle = '#475569';
      ctx.font = `600 24px ${fontFamily}`;
      const sectionsStr = ex.sections.map((s) => SECTION_LABELS[s][lang]).join(' · ');
      const notes = pickText(ex.notes, lang);
      ctx.fillText(notes ? `${sectionsStr} — ${notes.slice(0, 60)}` : sectionsStr, textX, y + 100);
    }
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const imgData = canvas.toDataURL('image/png', 0.95);
  pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  pdf.save(`exam-schedule${sectionFilter ? `-section-${sectionFilter}` : ''}.pdf`);
}
