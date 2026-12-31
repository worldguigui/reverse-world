import { createCanvas,Path2D } from '@napi-rs/canvas';
import { mkdirSync,writeFileSync } from 'node:fs';
import { printAsset } from '../src/atlas/prints.js';
import { prints } from '../src/core/prints.js';
mkdirSync('public/atlas/prints',{recursive:true});
for (const kind of Object.keys(prints)) {
  const canvas=printAsset(kind,()=>createCanvas(1,1),Path2D);
  writeFileSync('public/atlas/prints/'+kind+'.png',canvas.toBuffer('image/png'));
}
