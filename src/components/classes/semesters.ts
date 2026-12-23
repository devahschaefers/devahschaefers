// The semesters, with where each stands from today: the one that is on, and
// the ones still to come, are marked in the notebook.

import { semesters, type Semester } from '../../data/classes';

export type Season = 'spring' | 'summer' | 'fall' | 'highschool';
export interface DatedSemester extends Semester { season: Season; isActive: boolean; isFuture: boolean }

const SEASONS: Season[] = ['spring', 'summer', 'fall'];
/** The last days of the spring and the summer semester, as month and day. */
const SPRING_ENDS = [5, 18];
const SUMMER_ENDS = [8, 19];

const seasonOf = (id: string): Season => (id === 'highschool' ? 'highschool' : (id.split('-')[0] as Season));
/** Semesters in the order they come; high school before all of them. */
const orderOf = (id: string) => (id === 'highschool' ? -Infinity : Number(id.split('-')[1]) * SEASONS.length + SEASONS.indexOf(seasonOf(id)));

function activeId(today: Date): string {
  const month = today.getMonth() + 1, day = today.getDate();
  const isBy = ([lastMonth, lastDay]: number[]) => month < lastMonth || (month === lastMonth && day <= lastDay);
  return `${isBy(SPRING_ENDS) ? 'spring' : isBy(SUMMER_ENDS) ? 'summer' : 'fall'}-${today.getFullYear()}`;
}

export function datedSemesters(today = new Date()): DatedSemester[] {
  const active = activeId(today);
  return semesters.map((semester) => ({ ...semester, season: seasonOf(semester.id), isActive: semester.id === active, isFuture: orderOf(semester.id) > orderOf(active) }));
}
