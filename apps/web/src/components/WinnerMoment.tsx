import { useEffect, useRef } from 'react';
import { TEAM_COLORS, TEAM_NAMES, WINNER_SECONDS, type Player, type RoundResult } from '@fgn/shared';
import { audio } from '../audio/spatialAudio';
import { drawChime, drumrollFor, victoryFanfare } from '../audio/gameSounds';

/**
 * THE winner moment shared by games that end with the camera panning to the winner (an ongoing rule: see GAME_RULES.md #2).
 * `true` during the last WINNER_SECONDS of the finish sequence: the game screen then points EVERY player's camera at the winner
 * (`result.winnerId`; on a draw, nobody) and shows <WinnerBanner>. Before that, for the first part of the finish sequence, each
 * player simply keeps looking at their own view with no result shown.
 */
export function isWinnerMoment(frozen: boolean, result: RoundResult | null, finishEndsAt: number | null, serverNow: () => number): boolean {
  return frozen && result !== null && finishEndsAt !== null && finishEndsAt - serverNow() <= WINNER_SECONDS * 1000;
}

/**
 * How big a victory-point number is drawn, as a multiple of its normal size: the more points won, the bigger it looks (the same
 * idea as Tap Race's count growing with every tap). 1 point is normal size, it grows quickly at first (6 points is about 1.9x)
 * and levels off towards about 2.4x, so a huge win is big without taking over the screen.
 */
export function vpScale(points: number): number {
  return 1 + 1.4 * (1 - Math.exp(-(Math.max(1, points) - 1) / 6));
}

/**
 * "The winner is X +1" (or "It's a draw!"), big and centred near the top of the game view. In a team game it names the winning team and lists its members.
 * `players` is where the member names come from.
 */
export function WinnerBanner({ result, players }: { result: RoundResult; players: Player[] }) {
  // A dark see-through layer over the game (about 40%), so the text is easy to read while the game still shows through behind it.
  const backdrop = <div className="winner-backdrop" aria-hidden="true" />;
  // A TEAM game: the camera is panned right out and the banner names the winning team (every member of it won a point).
  if (result.team && result.team.winner) {
    const team = result.team.winner;
    const names = new Map(players.map((p) => [p.id, p.name]));
    return (
      <>
        {backdrop}
        <div className="winner-banner" role="status">
          <span>The winner is</span>
          <strong style={{ color: TEAM_COLORS[team] }}>
            {result.team.names?.[team] ?? TEAM_NAMES[team]}
            <em className="winner-vp" style={{ fontSize: `${0.5 * vpScale(1)}em`, color: '#fff' }}>+{Object.values(result.vp ?? {})[0] ?? 1}{result.vp ? ' VP' : ''} each</em>
          </strong>
          <p className="winner-underdog">{result.team.members[team].map((id) => names.get(id) ?? 'a player').join(' · ')}</p>
        </div>
      </>
    );
  }
  if (!result.winner) {
    return (
      <>
        {backdrop}
        <div className="winner-banner" role="status">
          <strong>It's a draw!</strong>
        </div>
      </>
    );
  }
  return (
    <>
      {backdrop}
      <div className="winner-banner" role="status">
        <span>The winner is</span>
        <strong>
          {result.winner.name}
          <em className="winner-vp" style={{ fontSize: `${0.5 * vpScale(1)}em` }}>+{result.vp?.[result.winner.id] ?? 1}{result.vp ? ' VP' : ''}</em>
        </strong>
      </div>
    </>
  );
}

/**
 * The sound of the winner sequence, the same in every game: a DRUMROLL starts the moment the round freezes and keeps building,
 * and as the camera reaches the winner it crescendos into a VICTORY FANFARE (a draw gets a soft chime instead). Everything is
 * scheduled ahead on the audio clock at the moment the round freezes, so the fanfare lands right as the banner appears. It is
 * heard equally by everyone (players and spectators), follows the sound on/off setting, and only plays when you SEE the round
 * end (joining during the sequence stays silent). Call it once from the game screen.
 */
export function useWinnerSounds(frozen: boolean, result: RoundResult | null, finishEndsAt: number | null, serverNow: () => number) {
  const wasFrozen = useRef(frozen); // starts as it is now: arriving already frozen makes no noise
  useEffect(() => {
    if (frozen && !wasFrozen.current && result && finishEndsAt !== null) {
      const untilWinner = Math.max(0.4, (finishEndsAt - serverNow() - WINNER_SECONDS * 1000) / 1000); // seconds until the camera starts to pan
      const roll = untilWinner + 0.45; // the roll peaks just after the pan begins, and the fanfare lands on its last stroke
      audio.playFlat(drumrollFor(roll), 0.65);
      audio.playFlat(result.winner ? victoryFanfare : drawChime, 0.7, roll);
    }
    wasFrozen.current = frozen;
  }, [frozen, result, finishEndsAt, serverNow]);
}
