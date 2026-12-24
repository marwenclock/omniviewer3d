import { ctx, escHtml } from '../context';
import { panels, registerPanel, registerCommand } from '../registry';
import { t } from '../i18n';
import type { Unit } from '../stats';

// Tools most visits never open load when they are first used, not with the page (roadmap: performance budget).
// Each one leaves a light stand-in panel; the real module registers itself over it and the panel redraws.

const modules = {
  report: () => import('./report'),
  compare: () => import('./compare').then((m) => { m.initCompare(); return m; }),
  turntable: () => import('./turntable'),
  batch: () => import('./batch'),
};
type Id = keyof typeof modules;
const loaded = new Map<Id, Promise<any>>();

/** Loads a tool's code once. A failed download (offline, or a page from before an update) can be tried again. */
function load<K extends Id>(id: K): ReturnType<(typeof modules)[K]> {
  if (!loaded.has(id)) {
    const p = modules[id]() as Promise<any>;
    loaded.set(id, p);
    p.catch(() => loaded.delete(id));
  }
  return loaded.get(id) as ReturnType<(typeof modules)[K]>;
}
const failed = (e: any) => {
  console.warn(e);
  ctx.toast(t('This tool could not be loaded. Check your connection, then try again or reload the page.'), true);
};

function lazyPanel(id: string, module: Id, label: string, icon: string, hint: string) {
  let error = false;
  const start = () => {
    error = false;
    load(module).then(() => {
      if (ctx.activeTool() !== id) return;
      panels.get(id)?.onActivate?.();
      ctx.renderDetails();
    }, (e) => { error = true; failed(e); if (ctx.activeTool() === id) ctx.renderDetails(); });
  };
  registerPanel({
    id, label, icon, hint,
    render: () => (error ? `<div class="btn-row"><button class="btn-solid" data-lazyretry>${escHtml(t('Try again'))}</button></div>` : `<p class="note" style="margin-top:0" role="status">${escHtml(t('Loading…'))}</p>`),
    bind: (host) => host.querySelector('[data-lazyretry]')?.addEventListener('click', () => { start(); ctx.renderDetails(); }),
    onActivate: start,
  });
}

export const showBatchDialog = () => { load('batch').then((m) => m.showBatchDialog(), failed); };
export const batchFiles = (files: File[]) => { load('batch').then((m) => m.batchFiles(files), failed); };
export const compareWith = (files: File[], unit?: Unit): Promise<void> => load('compare').then((m) => m.compareWith(files, unit), failed);

export function initLazyTools() {
  const has = () => !!ctx.viewer.model;
  lazyPanel('report', 'report', 'Inspection report', 'report', 'A printable summary you can send: size, units, checks, measurements and views');
  lazyPanel('drawing', 'report', 'Technical drawing', 'drawing', 'Front, top and right views with overall dimensions, as an SVG sheet');
  lazyPanel('compare', 'compare', 'Compare models', 'compare', 'B is the comparison model: orange overlay, side by side, or drag the divider in Wipe view');
  lazyPanel('turntable', 'turntable', 'Turntable video / GIF', 'video', 'Frame the model how you like it, then record a 360° spin');
  registerCommand(
    { id: 'report', label: 'Inspection report (HTML)…', group: 'Inspect', keywords: 'pdf print summary send dimensions checks', run: () => ctx.setTool('report'), enabled: has },
    { id: 'drawing', label: 'Technical drawing (3 views + dimensions)…', group: 'Inspect', keywords: 'blueprint orthographic sheet svg dimensions', run: () => ctx.setTool('drawing'), enabled: () => !!ctx.caps()?.hasMesh },
    { id: 'compare', label: 'Compare with another model…', group: 'Inspect', keywords: 'diff revision version overlay wipe deviation', run: () => ctx.setTool('compare'), enabled: has },
    { id: 'turntable', label: 'Turntable video / GIF', group: 'Present', keywords: 'record spin 360 animation mp4 webm gif', run: () => ctx.setTool('turntable'), enabled: has },
    { id: 'batch', label: 'Batch convert or render many files…', group: 'File', keywords: 'bulk multiple convert zip product shots png images', run: showBatchDialog },
  );
  // Offline use: the service worker keeps only what was fetched, so once someone is working on a model, quietly
  // fetch these tools and the common exporters. Skipped on data-saver connections and without a service worker.
  const off = ctx.viewer.onChange(() => {
    if (!ctx.viewer.model) return;
    off();
    if (!navigator.serviceWorker?.controller || (navigator as any).connection?.saveData) return;
    setTimeout(async () => {
      const quiet = [...(Object.keys(modules) as Id[]).map((id) => () => load(id)),
        () => import('three/addons/exporters/STLExporter.js'), () => import('three/addons/exporters/GLTFExporter.js'),
        () => import('three/addons/exporters/OBJExporter.js'), () => import('../writers'), () => import('../writers2')];
      for (const get of quiet) { try { await get(); } catch { return; } }
    }, 8000);
  });
}
