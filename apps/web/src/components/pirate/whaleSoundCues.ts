
/**
 * WHEN THE WHALE'S SOUNDS PLAY. The whale makes three visits (the peek, the blow, the big breach); each sound has a cue on each visit: whether it plays (`on`), when (`at`: seconds after
 * the visit starts) and how loud (`gain`). Set on the whale sound timing page (the numbers there are pasted in here), and read by `PirateScene.whaleSounds`.
 * (Set on the timing page, 2026-12: peek 0.57 appears; blow rumble 0.4, spout 3.52, appears 5.11; breach rumble 0.4, appears 3.04, spout 4.39 soft, splash 6.5 which is the crash.)
 */
export type WhaleVisit = 'peek' | 'blow' | 'breach';
export type WhaleSoundId = 'rumble' | 'appears' | 'spout' | 'splash';
export interface WhaleCue { sound: WhaleSoundId; on: boolean; at: number; gain: number }


export const WHALE_CUES: Record<WhaleVisit, WhaleCue[]> = {
  peek: [
    { sound: 'rumble', on: false, at: 0.4, gain: 1.6 },
    { sound: 'appears', on: true, at: 0.57, gain: 1.4 },
    { sound: 'spout', on: false, at: 2, gain: 1.2 },
    { sound: 'splash', on: false, at: 5, gain: 1.8 },
  ],
  blow: [
    { sound: 'rumble', on: true, at: 0.4, gain: 1.6 },
    { sound: 'appears', on: true, at: 5.11, gain: 1.4 },
    { sound: 'spout', on: true, at: 3.52, gain: 1.2 },
    { sound: 'splash', on: false, at: 0.52, gain: 1.8 },
  ],
  breach: [
    { sound: 'rumble', on: true, at: 0.4, gain: 1.6 },
    { sound: 'appears', on: true, at: 3.04, gain: 1.45 },
    { sound: 'spout', on: true, at: 4.39, gain: 0.5 },
    { sound: 'splash', on: true, at: 6.5, gain: 1.65 },
  ],
};
