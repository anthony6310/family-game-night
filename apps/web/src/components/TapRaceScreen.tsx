import TapOverlay from './TapOverlay';
import { useLatest } from './useLatest';
import { StartCountdown, introProgress } from './StartCountdown';
import { useStarted } from './useStarted';
import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/spatialAudio';
import { labBuzz } from '../audio/tapSounds';
import { spendTap, type GameAction, type Player, type RoundResult, type TapBucket, type TapRaceView } from '@fgn/shared';
import { useRemainingMs } from './Countdown';
import { TapRaceScene, type ButtonStyle } from './taprace/TapRaceScene';
import { WinnerBanner, isWinnerMoment, useWinnerSounds } from './WinnerMoment';
import { FALLBACK_COLOR } from './playerColors';
import { SpectatorControls } from '../spectate/SpectatorControls';
import { useSpectatorCamera } from '../spectate/useSpectatorCamera';

interface Props {
  game: TapRaceView;
  players: Player[];
  /** Each player's chosen color (see the lobby's color picker): the same color in every game. */
  colors: Record<string, string>;
  selfId: string | null;
  serverNow: () => number;
  sendAction: (action: GameAction) => void;
  /** The round has ended and its finish sequence is playing: the button is dead. */
  frozen?: boolean;
  /** The decided result and the server time the finish sequence ends: while `frozen`, they drive Tap Race's own ending (below). */
  result?: RoundResult | null;
  finishEndsAt?: number | null;
}

/**
 * The Tap Race round: a full-screen three.js board with one button per player, a clock and a live scoreboard.
 * A player's camera sits above their own button and never moves; tapping anywhere presses it. A spectator gets the
 * shared spectator controls: follow any player's view.
 * The SERVER still does the real counting; the scene just shows its numbers. Loaded on demand (see LobbyPage), like Snowball.
 *
 * The ending is this screen's own (not the generic you-won / you-lost message): for the first part of the finish sequence
 * you just keep looking at your own button (no result yet), then the camera glides to the winner's button and a banner
 * names them for the last WINNER_SECONDS (shared by every winner-pan game: see WinnerMoment).
 */
export default function TapRaceScreen({ game, players, colors, selfId, serverNow, sendAction, frozen = false, result = null, finishEndsAt = null }: Props) {
  const latestGame = useLatest(game); // (the scene lives on, so what it reads must be the newest `game`: GO moves while phones get the game on screen)
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<TapRaceScene | null>(null);
  const remainingMs = useRemainingMs(game.endsAt, serverNow);
  const over = remainingMs <= 0;
  const started = useStarted(game.startsAt, serverNow); // (no control before GO)
  // Optimistic local counter so your own button reacts the instant you tap; everyone else's count is the server's. It only counts a tap the server WILL count (the same rate rule: shared/tapLimit.ts),
  // and whenever you pause it snaps to the server's number for you, so what you see is never more than a moment ahead of the score everyone else sees.
  const [myTaps, setMyTaps] = useState(0);
  const bucket = useRef<TapBucket | undefined>(undefined);
  const lastTapAt = useRef(0); // (performance.now of your last counted tap)
  // In a tie-breaker, players outside the tie are spectators: they aren't in the game's tap table.
  const isPlayer = selfId !== null && selfId in game.taps;

  // Colors and names are fixed when the round starts (a player leaving mustn't recolor everyone).
  const styles = useMemo<ButtonStyle[]>(
    () => players.filter((p) => p.id in game.taps).map((p) => ({ id: p.id, name: p.name, color: colors[p.id] ?? FALLBACK_COLOR, avatarUrl: p.avatarUrl })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // The lab hums from the moment this screen is up until it goes away (the theme is played by the room screen: audio/gameThemes.ts).
  useEffect(() => audio.startBed(labBuzz, 0.35), []);

  // Create the 3D scene once; tear it down (freeing GPU memory) when the round screen closes.
  useEffect(() => {
    const s = new TapRaceScene(container.current!, styles, isPlayer ? selfId : null);
    scene.current = s;
    s.introFactor = () => introProgress(latestGame.current.startsAt, serverNow()); // the camera's start-countdown move (see StartCountdown)
    return () => {
      s.dispose();
      scene.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // How far through the round we are: the sparks get fiercer as it goes on. (Set before the counts, which is when sparks are made.)
  const roundMs = game.endsAt - game.startsAt;
  useEffect(() => {
    scene.current?.setProgress(1 - remainingMs / roundMs, remainingMs / 1000);
  }, [remainingMs, roundMs]);

  // Feed the latest counts to the scene (yours is the instant local one).
  const counts = useMemo(() => (isPlayer && selfId ? { ...game.taps, [selfId]: Math.max(myTaps, game.taps[selfId] ?? 0) } : game.taps), [game.taps, myTaps, isPlayer, selfId]);
  useEffect(() => {
    scene.current?.setCounts(counts);
  }, [counts]);

  // Spectators choose whose view to follow.
  const subjects = useMemo(() => styles.map((s) => ({ id: s.id, name: s.name, color: s.color })), [styles]);
  const camera = useSpectatorCamera(subjects, !isPlayer);
  // The winner's moment (shared with other games: see WinnerMoment). The camera goes to the winner's button for
  // EVERYONE (players and spectators alike); on a draw nobody wins, so it pulls back to show the whole board.
  const winnerMoment = isWinnerMoment(frozen, result, finishEndsAt, serverNow);
  useWinnerSounds(frozen, result, finishEndsAt, serverNow); // drumroll, then the fanfare as the camera reaches the winner
  const winnerId = result?.winnerId ?? null;
  useEffect(() => {
    if (winnerMoment) scene.current?.setCameraView({ targetId: winnerId });
    else if (!isPlayer) scene.current?.setCameraView({ targetId: camera.targetId });
  }, [winnerMoment, winnerId, isPlayer, camera.targetId]);

  // pointerdown fires the instant a finger lands (a click waits for release), and anywhere on the screen counts as a tap.
  function onTap() {
    if (!isPlayer || !started || over || frozen) return;
    const next = spendTap(bucket.current, serverNow()); // (the server's own rule, on the synced clock)
    if (!next) return; // tapping faster than the server counts: it would not count this one, so neither do we, and it is not sent
    bucket.current = next;
    lastTapAt.current = performance.now();
    setMyTaps((n) => n + 1);
    sendAction({ type: 'tap' });
  }
  // When you stop tapping for a moment, your own number becomes the server's (the truth), however far a stream of taps had drifted ahead of it.
  useEffect(() => {
    if (!isPlayer || !selfId) return;
    const id = setInterval(() => {
      if (performance.now() - lastTapAt.current < 700) return;
      const server = latestGame.current.taps[selfId] ?? 0;
      setMyTaps((n) => (n === server ? n : server));
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayer, selfId]);

  const best = Math.max(1, ...Object.values(counts));
  const standings = styles
    .map((s) => ({ ...s, taps: counts[s.id] ?? 0 }))
    .sort((a, b) => b.taps - a.taps);

  return (
    <div className="snow-screen tap-screen">
      <StartCountdown goAt={game.startsAt} serverNow={serverNow} />
      {/* The board. For a player, a tap on it presses their button. (touch-action is off in CSS, so a tap is never a scroll or zoom.) */}
      <div className="snow-canvas" ref={container} onPointerDown={onTap} onContextMenu={(e) => e.preventDefault()} />
      {isPlayer && <TapOverlay label="Tap to race" active={started && !frozen && !over} roundKey={game.startsAt} />}

      <div className="snow-hud">
        <div className="snow-timer">{over ? 'Time!' : Math.ceil(remainingMs / 1000)}</div>
        <ul className="snow-standings">
          {standings.map(({ id, name, color, taps }) => (
            <li key={id} className={id === selfId ? 'me' : ''}>
              <span className="dot" style={{ background: color }} />
              <span className="snow-name">{name}</span>
              <span className="snow-size">{taps}</span>
            </li>
          ))}
        </ul>
      </div>

      {winnerMoment && result && <WinnerBanner result={result} players={players} />}

      {!isPlayer && !frozen && <SpectatorControls camera={camera} />}
    </div>
  );
}
