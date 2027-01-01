import { writable } from 'svelte/store';

const today = () => new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date());

/** What the sitter picked inside the booth. Kept for the whole visit. */
export const choice = writable({ film: 'bw', paper: 'white', emoji: '\u{1F34B}', color: '#d9a441', label: today(), seat: 0 });
export const photos = writable([]);
/** The strip being handled: { id, image, base, thumb, decor, saved } */
export const strip = writable(null);
