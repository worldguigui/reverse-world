export async function readImageSource(file) {
  const item=await readAsset(file);
  if (item.audio) throw Error('请选择图片');
  return item.src;
}

export async function readAsset(file) {
  const audio=/^audio\/(mpeg|mp4|ogg|wav|flac|webm)$/.test(file.type);
  if (!audio && !['image/gif','image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type)) throw Error('请选择 PNG、JPEG、WebP、GIF、SVG 图片或受支持的音频');
  const src = await new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  if (audio) return {name:file.name,src,audio:true};
  const image = new Image();
  image.src = src;
  await image.decode();
  // Rasterize SVG in an image context. No uploaded markup enters the document.
  if (file.type==='image/svg+xml') {
    const canvas=document.createElement('canvas');
    const scale=2048/Math.max(image.width,image.height);
    canvas.width=Math.max(1,image.width*scale);
    canvas.height=Math.max(1,image.height*scale);
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return {name:file.name+'.png',src:canvas.toDataURL()};
  }
  return {name:file.name,src};
}
