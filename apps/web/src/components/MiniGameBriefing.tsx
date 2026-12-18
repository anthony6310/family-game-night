import { TEAM_IDS, getGame, teamNamesFor, type GameId, type RoomState } from '@fgn/shared';
import { useRoom } from '../room/RoomContext';
import { Countdown, useRemainingMs } from './Countdown';
import { TeamPanel } from './TeamPanel';
import { PlayersStrip } from './lobby/PlayersStrip';

/**
 * THE PRE-GAME STEP of the main game: a mini-game was picked (the roulette just landed on it) and everyone gets a moment before it starts. It shows the game (its picture, name and what it is about:
 * the game's own description), for a team game the two teams (a player may change side while each side keeps a member; a one-against-all game explains that the sides are drawn when the round
 * starts), and everyone readies up. When all are ready the usual 3, 2, 1 runs (`countdown`) and then the loading page and the game. A player who never readies up is readied by the timer.
 */
export function MiniGameBriefing({ room, selfId, serverNow, error, images, run, onLeave }: {
  room: RoomState; selfId: string | null; serverNow: () => number; error: string | null; images: Partial<Record<GameId, string>>;
  run: (action: Promise<string | null>) => Promise<void>; onLeave: () => void;
}) {
  const { setReady, setTeam, returnToLobby } = useRoom();
  const game = getGame(room.settings.gameId);
  const isHost = room.hostId === selfId;
  const amReady = selfId !== null && room.readyIds.includes(selfId);
  const counting = room.phase === 'countdown' && room.countdownEndsAt !== null;
  const secondsLeft = Math.max(0, Math.ceil(useRemainingMs(room.briefingEndsAt ?? 0, serverNow) / 1000));
  const waitingOn = room.players.filter((p) => !room.readyIds.includes(p.id)).length;
  const names = teamNamesFor(game?.teamNames);
  const image = game ? images[game.id as GameId] : undefined;
  const teamCounts = TEAM_IDS.map((t) => room.players.filter((p) => room.teams[p.id] === t).length);

  return (
    <main className="page hub briefing">
      <p className="muted">Round {room.main?.round} is over. Next, a mini-game!</p>
      <h1 className="room-title">{game?.name ?? 'A mini-game'}</h1>
      {image && <img className="briefing-art" src={image} alt="" draggable={false} />}
      {game && <p className="briefing-text">{game.description}</p>}

      {game?.teams && !game.lone && (
        <TeamPanel hideTitle room={room} selfId={selfId} isHost={false} onPick={(team) => run(setTeam(team))} onSwap={() => undefined} />
      )}
      {game?.lone && <p className="muted">One player is picked at random as {names.purple} when the round starts. Everyone else is {names.yellow}.</p>}
      {game?.teams && !game.lone && teamCounts.some((n) => n === 0) && <p className="error">A team game needs at least one player on each team.</p>}

      <PlayersStrip room={room} selfId={selfId} onOpen={() => undefined} />
      {counting
        ? <Countdown endsAt={room.countdownEndsAt!} serverNow={serverNow} />
        : <p className="muted hub-status">{waitingOn > 0 ? `Waiting for ${waitingOn} ${waitingOn === 1 ? 'player' : 'players'} to ready up… (starting by itself in ${secondsLeft}s)` : ''}</p>}
      {error && <p className="error">{error}</p>}
      <button className={amReady ? 'hub-ready' : 'primary hub-ready'} disabled={counting && amReady} onClick={() => run(setReady(!amReady))}>
        {amReady ? 'Not ready' : "I'm ready!"}
      </button>
      <nav className="hub-bar" aria-label="Menu">
        {isHost && <button onClick={() => run(returnToLobby())}>End the match</button>}
        <button onClick={onLeave}>Leave the room</button>
      </nav>
    </main>
  );
}
