import { screen } from '#lib/ui/screen.js';
import type { PageLoad } from './$types';

// From the phone's copy when it has one (src/lib/ui/screen.ts).
export const load: PageLoad = (event) => screen(event, 'tasks');
