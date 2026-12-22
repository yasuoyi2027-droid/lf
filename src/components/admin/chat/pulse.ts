'use client';
// Runs in every admin page: keeps "online" alive for who is answering, counts who is waiting and rings on a new message.
import { useEffect, useState } from 'react';

const URL_ = '/admin/atendimento-dados/';
const EVT = 'lf:chat-available';

/** Two short notes, no file to download. Browsers only allow it after the first click on the page. */
function ring() {
  try {
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') { ctx.close(); return; }
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.16;
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.start(t); o.stop(t + 0.32);
    });
    setTimeout(() => ctx.close(), 900);
  } catch { /* no sound: the badge still shows it */ }
}

export async function setChatAvailable(on: boolean): Promise<boolean> {
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: 'available', on }) });
    if (r.ok) window.dispatchEvent(new Event(EVT));
    return r.ok;
  } catch { return false; }
}

export function useChatPulse(enabled: boolean): number {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let newest = -1, stop = false;
    const beat = async () => {
      try {
        const r = await fetch(`${URL_}?pulse=1`, { cache: 'no-store' });
        if (!r.ok || stop) return;
        const j = (await r.json()) as { available: boolean; waiting: number; newest: number };
        if (newest >= 0 && j.newest > newest && j.available) ring();
        newest = j.newest;
        setWaiting(j.waiting);
      } catch { /* offline */ }
    };
    beat();
    // also with the tab in the background (the browser slows it down to once a minute)
    const t = setInterval(beat, 12_000);
    window.addEventListener(EVT, beat);
    return () => { stop = true; clearInterval(t); window.removeEventListener(EVT, beat); };
  }, [enabled]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = waiting ? `(${waiting}) ${base}` : base;
  }, [waiting]);
  return waiting;
}
