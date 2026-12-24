// Feature modules register their tool panels and commands here.
import { initPrintTools } from './print';
import { initCutTools } from './cut';
import { initCaps } from './caps';
import { initPaletteAndMenu } from './palette';
import { initViews } from './views';
import { initLook } from './look';
import { initBuild } from './build';
import { initAssets } from './assets';
import { initPrepare } from './prepare';
import { initLazyTools } from './lazy';
import { initPieces } from './pieces';

export function initFeatures() {
  initPrintTools();
  initCutTools();
  initCaps();
  initPaletteAndMenu();
  initViews();
  initLook();
  initBuild();
  initAssets();
  initPrepare();
  initLazyTools();
  initPieces();
}
