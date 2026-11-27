// Which reel list the app loads. Flip SAMPLE to true to develop against the
// 30-video sample feed; the shapes of both files are identical.
import sample from './reels.sample.json';
import real from './reels.json';

const SAMPLE = false;

export const reels = (SAMPLE ? sample : real).reels;
