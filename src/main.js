import { mount } from 'svelte';
import '@fontsource/yellowtail/400.css';
import '@fontsource/league-gothic/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/covered-by-your-grace/400.css';
import './app.css';
import App from './App.svelte';

export default mount(App, { target: document.getElementById('app') });
