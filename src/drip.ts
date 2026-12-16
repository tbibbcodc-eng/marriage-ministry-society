import type { Couple, Level, User } from './types';
import { addDays } from './util';

export const LEVEL_GAP_DAYS = 30;
export const LEVEL_COUNT = 10;

export type LevelStatus = 'open' | 'done' | 'locked_date' | 'locked_spouse' | 'locked_both';

export type LevelState = {
  level: Level;
  status: LevelStatus;
  unlockDate: Date;              // the date this level's drip opens, from the couple's join date
  meDone: boolean;
  spouseDone: boolean;
  waitingOn: string[];           // names of people who still owe the previous level's together step
  prevLevelName: string | null;
};

export function unlockDate(joinDate: string, levelNumber: number): Date {
  return addDays(joinDate, (levelNumber - 1) * LEVEL_GAP_DAYS);
}

/**
 * Compute the state of every level for one person in a couple.
 * A level is open when its drip date has passed AND both spouses completed the previous level's together step.
 * Level 1 only needs the drip date, which is the join date itself.
 */
export function trackState(
  levels: Level[],
  couple: Couple,
  me: User,
  spouse: User | null,
  completions: { level_number: number; user_id: number }[],
  now = new Date(),
): LevelState[] {
  const done = (lvl: number, userId: number | null) =>
    userId != null && completions.some((c) => c.level_number === lvl && c.user_id === userId);

  const sorted = [...levels].sort((a, b) => a.number - b.number);
  return sorted.map((level, i) => {
    const date = unlockDate(couple.join_date, level.number);
    const dateReached = now.getTime() >= date.getTime();
    const prev = i > 0 ? sorted[i - 1] : null;

    const meDone = done(level.number, me.id);
    const spouseDone = done(level.number, spouse?.id ?? null);

    let prevMe = true;
    let prevSpouse = true;
    if (prev) {
      prevMe = done(prev.number, me.id);
      prevSpouse = done(prev.number, spouse?.id ?? null);
    }
    const waitingOn: string[] = [];
    if (!prevMe) waitingOn.push(me.name);
    if (!prevSpouse) waitingOn.push(spouse ? spouse.name : 'your spouse (not joined yet)');

    let status: LevelStatus;
    if (!dateReached && waitingOn.length) status = 'locked_both';
    else if (!dateReached) status = 'locked_date';
    else if (waitingOn.length) status = 'locked_spouse';
    else if (meDone && spouseDone) status = 'done';
    else status = 'open';

    return { level, status, unlockDate: date, meDone, spouseDone, waitingOn, prevLevelName: prev?.name ?? null };
  });
}

/** The highest level the couple can currently open. */
export function currentLevel(states: LevelState[]): LevelState | null {
  const openOrDone = states.filter((s) => s.status === 'open' || s.status === 'done');
  return openOrDone.length ? openOrDone[openOrDone.length - 1] : null;
}
