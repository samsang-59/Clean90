// scoring.service — the shared math (Doc 07).
//
// Every function here is PURE: it takes already-fetched data as arguments and
// returns numbers. NO database access, no async, no imports. The calling
// service owns the fetch and passes the data in.
//
// Why pure (Doc 07 §3): the leaderboard scores the whole field at once. If
// these functions fetched their own data, 500 players would mean 500 hidden
// queries (the N+1 problem). Instead the caller batches ONE query, then loops
// these in memory. It also makes every function unit-testable with a fake
// array — no database, no mocks.

/**
 * Walk a run's check-ins in day order and measure its streaks.
 *
 * @param {Array<{day_number: number, status: 'clean'|'off'|'rest'}>} checkinRows
 *        One run's check-ins, ordered by day_number ascending.
 * @returns {{current: number, best: number, bestReachedDay: number|null}}
 *          current        - the trailing streak right now
 *          best           - the high-water mark = THE SCORE
 *          bestReachedDay - day_number where `best` was FIRST reached
 */
export function computeStreak(checkinRows) {

  let current = 0;
  let best = 0;
  let bestReachedDay = null;

  for(let row of checkinRows){

    if(row.status == 'clean'){
      current += 1;
    } else if (row.status == 'off'){
      current = 0;
    } 

    if(current > best){
      best = current;
      bestReachedDay = row.day_number;
    }

  }
    return {current , best , bestReachedDay};
}

/**
 * Find which phase a given day falls in, and that phase's cheat allowance.
 *
 * @param {Array<{phase_number: number, day_length: number, cheat_allowance: number}>} rulesetPhases
 *        The ruleset's phase rules, ordered by phase_number ascending.
 * @param {number} currentDay - today - start_date + 1
 * @returns {{phaseNumber: number, start: number, end: number, cheatAllowance: number}}
 */
export function resolvePhase(rulesetPhases, currentDay) {
  // TODO
  if (currentDay < 1) {
    throw new Error(`resolvePhase: currentDay must be >= 1, got ${currentDay}`);
  }

  let start = 0 ,end = 0 , sum = 0 , phaseNumber = 0 , cheatAllowance = 0;
  // Walk the phases CUMULATIVELY until currentDay falls inside a window:
  for(let row of rulesetPhases){
    //   start = (sum of all EARLIER phases' day_length) + 1
    start = sum + 1;
    sum += row.day_length;
    //   end   = start + (this phase's day_length) - 1
    end = start + row.day_length - 1;

    if(currentDay >= start && currentDay <=end) {
      phaseNumber = row.phase_number;
      cheatAllowance = row.cheat_allowance;
      return {phaseNumber,start,end,cheatAllowance};
    }
  }

  let lastPhase = rulesetPhases[rulesetPhases.length-1];
  end = sum;
  start = sum - lastPhase.day_length + 1;
  phaseNumber = lastPhase.phase_number;
  cheatAllowance = lastPhase.cheat_allowance;
  return {phaseNumber,start,end,cheatAllowance};
  //
  // Do NOT hardcode (P-1)*10+1. The cumulative form must work for both
  // fixed-length ([10 x 9] -> 1-10, 11-20, ...) and variable-length
  // ([5,7,3] -> 1-5, 6-12, 13-15) rulesets, or Model B breaks.
}

/**
 * Count the 'off' days inside a phase window — the cheat count.
 *
 * @param {Array<{day_number: number, status: string}>} checkinRows
 * @param {number} start - first day_number of the window (inclusive)
 * @param {number} end   - last day_number of the window (inclusive)
 * @returns {number} cheatUsed
 */
export function countOffsInWindow(checkinRows, start, end) {
  // TODO
  let offCount = 0;
  // Tally rows where status === 'off' AND day_number is within [start, end].
  for(let row of checkinRows){
    if(row.status == 'off' && (row.day_number >=start && row.day_number <= end)){
      offCount++;
    }
  }
  return offCount;
  // Both bounds inclusive.
  //
  // The caller then computes: cheatLeft = cheatAllowance - cheatUsed
  // and eliminates when cheatUsed > cheatAllowance — STRICTLY greater.
  // Using your full allowance is allowed; exceeding it is what eliminates you.
}

/**
 * Sort players into leaderboard order and tag each with its rank.
 *
 * @param {Array<{enrollmentId: number, userId: number, display_name: string,
 *                score: number, totalCheats: number, bestReachedDay: number|null}>} playersWithStats
 * @returns {Array<object>} the same objects, ordered, each with a `rank` added
 */
export function rankPlayers(playersWithStats) {
  // TODO
  // Sort by a 3-level comparator:
  //   1. score          - higher wins
      const sorted = [...playersWithStats].sort((a ,b) => {
          // rule 1
          if(a.score != b.score){
            return b.score - a.score;
          }
          // rule 2
          else if(a.totalCheats != b.totalCheats){
            return a.totalCheats - b.totalCheats ;
          }
          // rule 3
          else {
            return a.bestReachedDay - b.bestReachedDay
          }
      })
       
      let rank = 0;
      for (let i=0;i<sorted.length;i++){
        const player = sorted[i];
        const previous = sorted[i-1];

        // for 1st position
        if(i==0) {
          rank = 1;
          player.rank = rank;
        }
        // tied
        else if(player.score === previous.score && (player.totalCheats === previous.totalCheats) && (player.bestReachedDay === previous.bestReachedDay) ){
          rank = i+1;
          player.rank = previous.rank ;
        }
        // not tied and not at 1st position
        else {
          rank = i+1;
          player.rank = rank;
        }

        
      }
      return sorted;
}
