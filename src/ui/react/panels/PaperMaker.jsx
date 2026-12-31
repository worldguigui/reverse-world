import { useEffect, useRef, useState } from 'react';
import { prints } from '../../../core/prints.js';
import { printAsset } from '../../../atlas/prints.js';

function render(canvas,image,options,points) {
  const {mode,border,paper,wear,tone,grain,shadow,crop}=options;
  const scale=Math.min(1,1440/Math.max(image.width,image.height));
  const w=canvas.width=Math.max(1,Math.round(image.width*scale));
  const h=canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d');
  const leaf=document.createElement('canvas');
  leaf.width=w; leaf.height=h;
  const c=leaf.getContext('2d');
  let seed=1966;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const pad=Math.min(Math.min(w,h)/5,border+shadow+2);
  c.save();
  if (mode==='手绘轮廓' && points.length>=3) {
    c.beginPath();
    for (const [x,y] of points) c.lineTo(x*w,y*h);
    c.closePath();
    c.clip();
  } else if (mode==='撕纸') {
    c.beginPath();
    for (let i=0;i<=w;i+=3) c.lineTo(i,pad+wear*(random()+1+Math.sin(i/54)));
    for (let i=w;i>=0;i-=3) c.lineTo(i,h-pad-wear*random());
    c.closePath();
    c.clip();
  } else if (mode==='椭圆') {
    c.beginPath();
    c.ellipse(w/2,h/2,w/2-pad,h/2-pad,0,0,Math.PI*2);
    c.clip();
  }
  c.filter='sepia('+tone+'%)';
  const f=crop/100;
  c.drawImage(image,image.width*f,image.height*f,image.width*(1-2*f),image.height*(1-2*f),
    pad,pad,w-2*pad,h-2*pad);
  c.restore();
  c.globalCompositeOperation='source-atop';
  for(let i=0;i<w*h*grain/1000;i++){
    c.fillStyle=random()<.5?'#391c1233':'#fff6d944';
    c.fillRect(random()*w,random()*h,1+random()*3,1.5);
  }
  if (border) {
    for(let i=0;i<48;i++) ctx.drawImage(leaf,border*Math.cos(i*Math.PI/24),border*Math.sin(i*Math.PI/24));
    ctx.globalCompositeOperation='source-in';
    ctx.fillStyle=paper;
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='source-over';
  }
  if (shadow) {
    ctx.shadowBlur=shadow;
    ctx.shadowOffsetY=shadow*.6;
    ctx.shadowColor='#211912bb';
  }
  ctx.drawImage(leaf,0,0);
  if(mode==='手绘轮廓' && points.length<3) {
    ctx.fillStyle='#f58237';
    for (const [x,y] of points) ctx.fillRect(x*w-5,y*h-5,10,10);
  }
}

export function PaperMaker({asset,item,save}) {
  const ref=useRef(null);
  const [points,setPoints]=useState([]);
  const [image,setImage]=useState(null);
  const [options,set]=useState({mode:'原透明通道',border:4,wear:9,grain:16,tone:25,
    shadow:0,crop:0,paper:'#f5ddad',red:'#9a3426',ink:'#252526',seed:1966});
  const generator=asset.startsWith('print_') && Object.hasOwn(prints,asset.slice(6))?asset.slice(6):null;
  useEffect(()=>{
    let live=true;
    const img=new Image();
    img.src=item.src;
    img.decode().then(()=>{if(live)setImage(img);}).catch(()=>setImage(null));
    return ()=>{live=false;};
  },[item.src]);
  useEffect(()=>{
    if (!image) return;
    const source=generator?printAsset(generator,()=>document.createElement('canvas'),Path2D,options):image;
    render(ref.current,source,options,points);
  },[image,options,points,generator]);
  function prop(key,label,max){
    return <label>{label}<input aria-label={label} type={max?'range':'color'} min="0" max={max}
      value={options[key]} onChange={e=>set({...options,[key]:max?+e.target.value:e.target.value})}/>
      {max && options[key]}</label>;
  }
  const disabled=!image || (options.mode==='手绘轮廓' && points.length<3);
  const finish=target=>save({name:item.name+' · 剪纸',src:ref.current.toDataURL()},target);
  return <details className="paper-maker">
    <summary>制作剪纸 · {item.name}</summary>
    <canvas ref={ref} onClick={e=>{
      if(options.mode!=='手绘轮廓') return;
      const r=e.currentTarget.getBoundingClientRect();
      setPoints([...points,[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]]);
    }}/>
    <label>轮廓<select value={options.mode} onChange={e=>set({...options,mode:e.target.value})}>
      {['原透明通道','撕纸','椭圆','手绘轮廓'].map(k=><option key={k}>{k}</option>)}
    </select></label>
    {options.mode==='手绘轮廓' && <>
      <small>依次点击预览图描出多边形，至少选三个点。</small>
      <button onClick={()=>setPoints(points.slice(0,-1))}>退一点</button>
      <button onClick={()=>setPoints([])}>清空轮廓</button>
    </>}
    {generator && <>{prop('ink','墨色')}{prop('red','强调色')}{prop('seed','随机种子',5000)}</>}
    {prop('crop','居中裁剪',40)}
    {options.mode==='撕纸' && prop('wear','撕裂',30)}
    {prop('border','描边',25)}{prop('paper','纸色')}{prop('tone','复古',100)}
    {prop('grain','颗粒',90)}{prop('shadow','阴影',24)}
    <div className="art-actions">
      <button disabled={disabled} onClick={()=>finish('asset')}>保存为新素材</button>
      <button disabled={disabled} onClick={()=>finish('layer')}>保存并添加到场景</button>
    </div>
  </details>;
}
