import { screen } from '#lib/ui/screen.js';
import type { PageLoad } from './$types';

// From the phone's copy when it has one (src/lib/ui/screen.ts): the list, or a month.
export const load: PageLoad = (event) => screen(event, 'plans');
