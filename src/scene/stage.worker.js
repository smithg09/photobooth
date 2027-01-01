import { serve } from '../lib/offthread.js';
import { createStage } from './stage.js';

let stage;
const api = new Proxy({
  async init(canvas, opts) { stage = await createStage(canvas, { ...opts, emit: (ev, data) => self.postMessage({ ev, data }) }); },
}, { get: (t, k) => t[k] ?? stage[k] });
serve(api);
