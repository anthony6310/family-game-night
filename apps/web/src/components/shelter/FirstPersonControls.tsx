import { Joystick } from '../Joystick';

/**
 * The camera stick: the bottom right of the screen (under the action zone). A real stick: hold a direction and the view keeps turning (see
 * `Joystick`'s look kind); it draws the same ghostly stick as the walking one, resting at the bottom right.
 * The walking stick is the shared `Joystick` on the left (`zone-move`).
 */
export function LookPad({ onTurn }: { onTurn: (dx: number, dy: number) => void }) {
  return <Joystick onTurn={onTurn} className="zone-look zone-look-short" rest="right" />;
}
