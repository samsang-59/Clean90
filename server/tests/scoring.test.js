// Phase 0 exit tests for the pure scoring math (Doc 09).
// No database, no mocks — these functions take plain arrays and return numbers.
import { computeStreak, resolvePhase, countOffsInWindow, rankPlayers } from '../services/scoring.js';

const C = (day_number, status) => ({ day_number, status });
const P = (display_name, score, totalCheats, bestReachedDay) =>
  ({ display_name, score, totalCheats, bestReachedDay });

const standard90 = Array.from({ length: 9 }, (_, i) => ({
  phase_number: i + 1,
  day_length: 10,
  cheat_allowance: [5, 4, 3, 2, 1, 0, 0, 0, 0][i],
}));

// Model B: variable-length phases. Proves resolvePhase is cumulative, not (P-1)*10+1.
const modelB = [
  { phase_number: 1, day_length: 5, cheat_allowance: 2 },
  { phase_number: 2, day_length: 7, cheat_allowance: 1 },
  { phase_number: 3, day_length: 3, cheat_allowance: 4 },
];

describe('computeStreak', () => {
  test('a rest day HOLDS the streak', () => {
    expect(computeStreak([C(1, 'clean'), C(2, 'rest'), C(3, 'clean')]))
      .toEqual({ current: 2, best: 2, bestReachedDay: 3 });
  });

  test('an off resets current but keeps best', () => {
    expect(computeStreak([C(1, 'clean'), C(2, 'clean'), C(3, 'off')]))
      .toEqual({ current: 0, best: 2, bestReachedDay: 2 });
  });

  test('bestReachedDay is the FIRST peak day — a later tie never overwrites it', () => {
    const rows = [C(1, 'clean'), C(2, 'clean'), C(3, 'off'), C(4, 'clean'), C(5, 'clean')];
    expect(computeStreak(rows).bestReachedDay).toBe(2);
  });

  test('a new record DOES move bestReachedDay', () => {
    const rows = [C(1, 'clean'), C(2, 'off'), C(3, 'clean'), C(4, 'clean')];
    expect(computeStreak(rows)).toEqual({ current: 2, best: 2, bestReachedDay: 4 });
  });

  test('no check-ins yet — the LEFT JOIN case', () => {
    expect(computeStreak([])).toEqual({ current: 0, best: 0, bestReachedDay: null });
  });

  test('rest days only — never any clean', () => {
    expect(computeStreak([C(1, 'rest'), C(2, 'rest')]))
      .toEqual({ current: 0, best: 0, bestReachedDay: null });
  });
});

describe('resolvePhase — fixed-length ruleset', () => {
  test.each([
    [1,  1, 1,  10, 5],
    [10, 1, 1,  10, 5],   // last day of phase 1
    [11, 2, 11, 20, 4],   // first day of phase 2
    [23, 3, 21, 30, 3],
    [55, 6, 51, 60, 0],   // the zero-allowance endgame
    [90, 9, 81, 90, 0],
  ])('day %i -> phase %i (%i-%i)', (day, phaseNumber, start, end, cheatAllowance) => {
    expect(resolvePhase(standard90, day)).toEqual({ phaseNumber, start, end, cheatAllowance });
  });
});

describe('resolvePhase — variable-length ruleset (Model B)', () => {
  test.each([
    [1,  1, 1,  5,  2],
    [5,  1, 1,  5,  2],
    [6,  2, 6,  12, 1],
    [12, 2, 6,  12, 1],
    [13, 3, 13, 15, 4],
    [15, 3, 13, 15, 4],
  ])('day %i -> phase %i (%i-%i)', (day, phaseNumber, start, end, cheatAllowance) => {
    expect(resolvePhase(modelB, day)).toEqual({ phaseNumber, start, end, cheatAllowance });
  });
});

describe('resolvePhase — edges', () => {
  test('past the last day clamps to the final phase (the pre-sweep gap)', () => {
    expect(resolvePhase(standard90, 91))
      .toEqual({ phaseNumber: 9, start: 81, end: 90, cheatAllowance: 0 });
    expect(resolvePhase(modelB, 20))
      .toEqual({ phaseNumber: 3, start: 13, end: 15, cheatAllowance: 4 });
  });

  test('day 0 or negative throws — that is a bug upstream, not a state', () => {
    expect(() => resolvePhase(standard90, 0)).toThrow(/currentDay must be >= 1/);
    expect(() => resolvePhase(standard90, -3)).toThrow(/currentDay must be >= 1/);
  });
});

describe('countOffsInWindow', () => {
  // 5 offs, all inside phase 1
  const rows = [C(2, 'off'), C(4, 'off'), C(6, 'off'), C(8, 'off'), C(9, 'off'), C(15, 'clean')];

  test('counts offs inside the window', () => {
    expect(countOffsInWindow(rows, 1, 10)).toBe(5);
  });

  test('cheat days RESET each phase — phase 1 offs do not count in phase 2', () => {
    expect(countOffsInWindow(rows, 11, 20)).toBe(0);
  });

  test('both bounds are inclusive', () => {
    const edge = [C(21, 'off'), C(30, 'off'), C(31, 'off')];
    expect(countOffsInWindow(edge, 21, 30)).toBe(2);
    expect(countOffsInWindow(edge, 21, 21)).toBe(1);
  });

  test('clean and rest are never counted', () => {
    expect(countOffsInWindow([C(1, 'clean'), C(2, 'rest')], 1, 10)).toBe(0);
  });

  test('whole-run window — the leaderboard totalCheats case', () => {
    expect(countOffsInWindow(rows, 1, 90)).toBe(5);
  });

  test('no check-ins', () => {
    expect(countOffsInWindow([], 1, 10)).toBe(0);
  });
});

describe('rankPlayers', () => {
  const ranks = (players) => rankPlayers(players).map((p) => `${p.display_name}:${p.rank}`).join(' ');

  test('all three tiebreaks, in priority order', () => {
    expect(ranks([
      P('Alice', 20, 3, 25), P('Bob', 20, 3, 18),
      P('Carol', 20, 1, 40), P('Dan', 30, 8, 60), P('Eve', 20, 3, 18),
    ])).toBe('Dan:1 Carol:2 Bob:3 Eve:3 Alice:5');
  });

  test('shared ranks WITH GAPS — 1,2,2,4 not 1,2,2,3', () => {
    expect(ranks([P('W', 50, 0, 10), P('X', 40, 1, 20), P('Y', 40, 1, 20), P('Z', 30, 2, 30)]))
      .toBe('W:1 X:2 Y:2 Z:4');
  });

  test('a three-way tie chains correctly', () => {
    expect(ranks([P('A', 10, 1, 5), P('B', 10, 1, 5), P('C', 10, 1, 5), P('D', 5, 1, 5)]))
      .toBe('A:1 B:1 C:1 D:4');
  });

  test('fewer cheats wins when score ties', () => {
    expect(ranks([P('Sloppy', 20, 5, 10), P('Clean', 20, 2, 99)])).toBe('Clean:1 Sloppy:2');
  });

  test('reaching the streak on a lower day wins when score and cheats tie', () => {
    expect(ranks([P('Late', 20, 2, 40), P('Early', 20, 2, 18)])).toBe('Early:1 Late:2');
  });

  test('a big score outranks a clean record', () => {
    expect(ranks([P('Clean', 10, 0, 10), P('Big', 40, 9, 90)])).toBe('Big:1 Clean:2');
  });

  test('one player, and an empty board', () => {
    expect(ranks([P('Solo', 7, 0, 7)])).toBe('Solo:1');
    expect(rankPlayers([])).toEqual([]);
  });

  test('does not mutate the caller array order', () => {
    const input = [P('A', 10, 0, 1), P('B', 20, 0, 1)];
    rankPlayers(input);
    expect(input[0].display_name).toBe('A');
  });
});
