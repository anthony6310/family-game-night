import { TEAM_COLORS, TEAM_IDS, TEAM_NAMES, getGame, type Player, type RoomState } from '@fgn/shared';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { useRemainingMs } from './Countdown';

interface Props {
  room: RoomState;
  selfId: string | null;
  error: string | null;
  serverNow: () => number;
  onSkip: () => void;
}

/** Shown after a round: who won, everyone's round score, and a countdown to what comes next. */
export function ResultsScreen({ room, selfId, error, serverNow, onSkip }: Props) {
  const result = room.result!;
  const winner = result.winner;
  const byId = new Map<string, Player>(room.players.map((p) => [p.id, p]));
  // Only players still in the room (someone may have left during the round).
  const rows = Object.entries(result.scores)
    .filter(([id]) => byId.has(id))
    .sort(([, a], [, b]) => b - a);
  const unit = getGame(room.settings.gameId)?.scoreLabel ?? ''; // "taps" for Tap Race; Snowball shows just the size number
  const secondsLeft = Math.ceil(useRemainingMs(room.resultsEndsAt ?? 0, serverNow) / 1000);

  const team = result.team;
  const vp = result.vp; // (the main game pays victory points by place; the old flow gives the winner one point)
  const points = vp ? `+${Object.values(vp)[0] ?? 3} VP` : '+1 point';
  const winnerPoints = vp && winner ? `+${vp[winner.id] ?? 3} VP` : '+1 point';
  return (
    <main className="page">
      {team ? (
        <>
          {team.winner ? (
            <>
              <h1 style={{ color: TEAM_COLORS[team.winner] }}><Icon name="trophy" /> {team.names[team.winner]} wins!</h1>
              <p className="muted">{selfId && team.members[team.winner].includes(selfId) ? `That's your team! ${points} each` : `${points} for each member`}</p>
            </>
          ) : (
            <>
              <h1>It's a draw!</h1>
              <p className="muted">The teams finished level. Nobody wins this round.</p>
            </>
          )}
          <p className="team-totals">
            {TEAM_IDS.map((t) => (
              <span key={t} style={{ color: TEAM_COLORS[t] }}>{team.names[t]}: <strong>{team.totals[t]}</strong></span>
            ))}
          </p>
        </>
      ) : winner ? (
        <>
          <Avatar url={winner.avatarUrl} name={winner.name} size={96} />
          <h1><Icon name="trophy" /> {winner.name} wins!</h1>
          <p className="muted">{winner.id === selfId ? `That's you! ${winnerPoints}` : winnerPoints}</p>
        </>
      ) : (
        <>
          <h1>It's a draw!</h1>
          <p className="muted">Nobody wins this round.</p>
        </>
      )}

      <ul className="players">
        {rows.map(([id, taps]) => (
          <li key={id}>
            <Avatar url={byId.get(id)!.avatarUrl} name={byId.get(id)!.name} size={36} />
            <span className="player-name">{byId.get(id)!.name}{id === selfId && ' (you)'}</span>
            <span>{unit ? `${taps} ${unit}` : taps}</span>
            {vp && <span className="muted">{vp[id] ? `+${vp[id]} VP` : ''}</span>}
            <span className="badge wins" title={vp ? 'Victory points this match' : 'Rounds won this session'}><Icon name="trophy" /> {room.scores[id] ?? 0}{vp ? ' VP' : ''}</span>
          </li>
        ))}
      </ul>

      <p className="muted">{vp ? 'Back to the kitchen' : 'Next up'} in {secondsLeft}…</p>
      {room.hostId === selfId && <button className="link" onClick={onSkip}>Skip</button>}
      {error && <p className="error">{error}</p>}
    </main>
  );
}
