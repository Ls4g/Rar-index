// A collector's own graded copy (a slab), recorded on their shelf holding.
// Kept in step with the database checks in 20261224_holding_grading.sql.
import { normaliseGradeLabel } from "./fx.ts";

export const GRADING_COMPANIES = ["BGS", "CGC", "PSA"] as const;
export type GradingCompany = (typeof GRADING_COMPANIES)[number];

// 10.0 down to 1.0 in tenths, the way slab labels read (9.8, 9.6, 9.4 ...).
export const GRADE_OPTIONS: string[] = Array.from({ length: 91 }, (_, index) => (10 - index / 10).toFixed(1));

export type CopyGrading = { company: GradingCompany; grade: string } | null;

export function readCopyGrading(row: { grading_company?: string | null; grade_label?: string | null }): CopyGrading {
  const company = row.grading_company?.trim().toUpperCase();
  const grade = normaliseGradeLabel(row.grade_label);
  if (!company || !grade || !(GRADING_COMPANIES as readonly string[]).includes(company) || !GRADE_OPTIONS.includes(grade)) return null;
  return { company: company as GradingCompany, grade };
}

export function copyGradingLabel(grading: CopyGrading) {
  return grading ? `${grading.company} ${grading.grade}` : null;
}
