// Flags of flag-icons 7.10.0 (MIT, see LICENSE). Windows has no flag emoji, so the flags are pictures.
import type { Lang } from '@/app/providers/Language';
import gb from './gb.svg';
import gbRound from './gb-round.svg';
import kh from './kh.svg';
import khRound from './kh-round.svg';

export const flags: Record<Lang, { wide: string; round: string }> = { en: { wide: gb, round: gbRound }, km: { wide: kh, round: khRound } };
