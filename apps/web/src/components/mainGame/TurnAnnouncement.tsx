/**
 * THE CHANGE OF TURN: for about two seconds, whenever a new player's turn starts, a veil fades in over the WHOLE table screen and says "Your turn" (to the player whose turn it is) or "X is playing" (to everyone else), then fades out.
 * It is a layer that takes every touch (nothing under it can be pressed while it is up), so nobody acts in the moment between turns. It lasts `TURN_ANNOUNCE_MS` (the CSS animation in styles.css has the same length).
 */
export const TURN_ANNOUNCE_MS = 2000;

export function TurnAnnouncement({ name, mine, color }: { name: string; mine: boolean; color: string }) {
  return (
    <div className="turn-announce" role="status" aria-live="assertive" onPointerDown={(e) => e.stopPropagation()}>
      <p className="turn-announce-text" style={{ ['--who' as string]: color }}>{mine ? 'Your turn' : `${name} is playing`}</p>
    </div>
  );
}
