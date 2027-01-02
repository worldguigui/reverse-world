import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {decodeRelief} from '../src/atlas/globe.js';
const root='public/atlas/';
const save=(name,c,quality)=>writeFileSync(root+name+'.webp',c.toBuffer('image/webp',quality));
for(const [name,width,q] of [['bureau',1640,84],['case-patina',1024,86],['player',800,86],['room-engraving',1280,81],['folio-0',480,75],['folio-1',480,75]]) {
  const image=await loadImage(root+name+'.png');
  const canvas=createCanvas(width,Math.round(width*image.height/image.width));
  canvas.getContext('2d').drawImage(image,0,0,width,canvas.height);
  save(name,canvas,q);
}
const desk=createCanvas(480,270);
desk.getContext('2d').drawImage(await loadImage(root+'bureau.png'),0,0,480,270);
save('arrival-desk',desk,62);
// Bake the relief's land footprint onto a small spherical map for the opening.
const g=decodeRelief(readFileSync(root+'relief.gz'));
const c=createCanvas(768,384),ctx=c.getContext('2d');
const {uv}=g.attributes;
ctx.drawImage(await loadImage(root+'ocean.webp'),0,0,768,384);
const land=await loadImage(root+'land.webp');
ctx.beginPath();
for(let i=0;i<g.index.count;i+=3){
  for(let j=0;j<3;j++){
    const v=g.index.getX(i+j);
    ctx[j?'lineTo':'moveTo'](768*uv.getX(v),384*(1-uv.getY(v)));
  }
  ctx.closePath();
}
ctx.clip();
ctx.drawImage(land,0,0,768,384);
save('mini-globe',c,82);
