import { useEffect, useRef, useState } from 'react';

const palettes = {
  落日: ['#f4dfb2','#dcb26d','#ce5b3a','#798b7f','#385560','#203541'],
  蓝夜: ['#ffe6ad','#8daebc','#e7bb77','#507695','#294260','#142038'],
  松烟: ['#ffeac4','#d1c79e','#ab4833','#89a19a','#416660','#183a35'],
};
const styles = ['港湾','山湖','沿岸剪影','松林剪影'];

function draw(canvas,style,palette,seed,caption) {
  const [paper,sky,sun,far,water,ink]=palettes[palette];
  const c=canvas.getContext('2d');
  const cutout=style.endsWith('剪影');
  const city=style==='港湾'||style==='沿岸剪影';
  let state=seed;
  const rand=()=> (state=state*16807%2147483647)/2147483647;
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  function shape(color,...points) {
    c.beginPath();
    for (let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    c.closePath();
    c.fillStyle=color;
    c.fill();
  }
  function pine(x,y,h,color) {
    rect(x-2,y-h,4,h,color);
    for (let n=0;n<5;n++) {
      const width=h*(.07+n*.024);
      const top=y-h+n*.14*h;
      shape(color,x,top,x+width,top+h*.3,x,top+h*.27,x-width,top+h*.3);
    }
  }
  function house(x,y,w,h) {
    const roof=y-h;
    const ridge=roof-w*(.28+rand()*.4);
    rect(x,roof,w,h,rand()<.65?water:ink);
    rect(x,roof,w*.22,h,far);
    rect(x+w*.7,ridge+8,7,roof-ridge,ink);
    shape(ink,x-4,roof,x+w*.35,ridge,x+w*.78,ridge,x+w+3,roof);
    shape(sun,x-2,roof,x+w*.35,ridge,x+w*.64,roof);
    for(let j=roof+10;j<y-8;j+=20)
      for(let i=x+8;i<x+w-7;i+=14) rect(i,j,6,10,rand()<.5?paper:ink);
  }
  c.clearRect(0,0,1200,720);
  const ground=cutout?645:475;
  if(!cutout) {
    const gradient=c.createLinearGradient(0,0,0,ground);
    gradient.addColorStop(0,sky);
    gradient.addColorStop(1,paper);
    rect(0,0,1200,ground,gradient);
    c.beginPath();
    c.arc(795,240,105,0,Math.PI*2);
    c.fillStyle=sun;
    c.fill();
    for(let i=0;i<28;i++) rect(rand()*1200,60+rand()*260,35+rand()*180,1+rand()*4,paper+'88');
    for(let j=0;j<2;j++) {
      const ridge=[0,ground];
      for(let x=0;x<=1200;x+=40)
        ridge.push(x,240+98*j+48*Math.sin((x+seed)/120+j)+rand()*64);
      shape(j?water:far,...ridge,1200,ground);
    }
    rect(0,ground,1200,720-ground,water);
    for(let i=0;i<820;i++) {
      const x=rand()*1200, y=rand()*245;
      rect(x,ground+y,rand()*83,1+rand()*3,
        Math.abs(x-750)<45+rand()*y*.5 ? paper+'c0' : (i%2?ink:sky)+'72');
    }
  }
  if(city) {
    for(let x=0;x<1200;){
      const w=38+rand()*54;
      if (cutout || x<595 || x>925) house(x,ground,w,(cutout?155:55)+rand()*(cutout?220:100));
      x+=w+3;
    }
    const x=385,y=ground-(cutout?430:255);
    rect(x-37,y,74,ground-y,ink);
    rect(x-33,y,48,ground-y,far);
    shape(ink,x-48,y,x,y-113,x+48,y);
    rect(x-2,y-128,4,75,ink);
    c.beginPath(); c.arc(x,y+36,23,0,Math.PI*2);
    c.fillStyle=paper; c.fill();
    rect(x-2,y+20,4,18,ink); rect(x,y+35,13,4,ink);
    for(let i=0;i<4;i++)rect(x-25+i*13,y+78,5,ground-y-95,ink);
  } else {
    for(let x=0;x<1200;x+=14+rand()*24) {
      const h=(.35+rand()*.65)*(cutout?435:180)*(1+.24*Math.cos(x/82));
      if(cutout || x<420 || x>910) pine(x,ground,h,ink);
    }
  }
  if(cutout) {
    shape(ink,0,ground-4,1200,ground-5,1200,ground+22,510,ground+30,0,ground+17);
  } else {
    shape(ink,633,555,821,555,779,581,667,581);
    shape(paper,738,379,735,546,650,546);
    shape(sun,748,400,804,546,748,546);
    rect(740,370,4,187,ink);
    c.strokeStyle=paper;
    c.lineWidth=5;
    c.strokeRect(19,19,1162,682);
    if(caption.trim()){
      c.font='bold 44px Georgia, SimSun, serif';
      rect(56,58,Math.min(555,c.measureText(caption).width)+56,85,ink);
      c.fillStyle=paper;
      c.fillText(caption,84,116,555);
    }
  }
  c.globalCompositeOperation='source-atop';
  for(let i=0;i<38000;i++)rect(rand()*1200,rand()*720,rand()*4,1.6,(i%2?ink:paper)+'30');
  c.globalCompositeOperation='source-over';
}

export function IllustrationMaker({name,layoutOnly,save}) {
  const ref=useRef(null);
  const [style,setStyle]=useState(styles[0]);
  const [palette,setPalette]=useState('落日');
  const [caption,setCaption]=useState(name);
  const [seed,setSeed]=useState(73);
  const [open,setOpen]=useState(false);
  const cutout=style.endsWith('剪影');
  useEffect(()=>{
    if(open) draw(ref.current,style,palette,seed,caption);
  },[style,palette,seed,caption,open]);
  function make(target){
    save({name:(caption.trim()||name)+' · '+style+' · '+palette+' '+seed,src:ref.current.toDataURL()},target);
  }
  return <details className="illustration-maker" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>生成插图或剪影</summary>
    <small>选模板直接生成，作品同时存入世界素材库。</small>
    <canvas width="1200" height="720" ref={ref} aria-label="插图预览"/>
    <label>模板<select value={style} onChange={e=>setStyle(e.target.value)}>
      {styles.map(s=><option key={s}>{s}</option>)}
    </select></label>
    <label>配色<select value={palette} onChange={e=>setPalette(e.target.value)}>
      {Object.keys(palettes).map(s=><option key={s}>{s}</option>)}
    </select></label>
    {!cutout && <label>题字<input value={caption} placeholder="留空不题字" maxLength={35}
      onChange={e=>setCaption(e.target.value)}/></label>}
    <div className="art-actions">
      <button onClick={()=>setSeed(seed+1)}>换一幅</button>
      <button onClick={()=>make('asset')}>存入素材库</button>
      <button onClick={()=>make('layer')}>添加为剪纸</button>
      {!cutout && <button onClick={()=>make('background')}>用作地点背景</button>}
      {!cutout && !layoutOnly && <button onClick={()=>make('event')}>用作事件插图</button>}
    </div>
  </details>;
}
