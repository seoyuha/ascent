"use strict";
// Selected official Kenney CC0 PNGs. Decorative props never affect collision geometry.
const CC0Art=(()=>{
 const imgs={};for(const k of ["sign_left","sign_right","fern","vine","pipe","cloud_trim","warning","signal","chain","girder","hazard_panel"]){const im=new Image();im.src="assets/cc0/"+k+".png";imgs[k]=im;}
 function draw(g,k,x,y,w=36,h=36,alpha=1){const im=imgs[k];if(!im||!im.complete||!im.naturalWidth)return;g.save();g.globalAlpha=alpha;g.imageSmoothingEnabled=false;g.drawImage(im,x,y,w,h);g.restore();}
 function wall(g,p,t) {
   const im=Art.img["tile_"+REGIONS[p.region].key], body=Art.img["wall_"+REGIONS[p.region].key]||im;
   if(!im||!im.complete||!im.naturalWidth){Art.platform(g,p,p.x,p.y,t,{});return;}
   g.save();g.beginPath();g.rect(p.x,p.y,p.w,p.h);g.clip();g.imageSmoothingEnabled=false;
   // Only the upper edge has a walkable rim; continuous masonry repeats below it.
   const sw=im.naturalWidth,sh=im.naturalHeight,cut=Math.max(1,Math.round(sh*.25)),bodyH=sh-cut;
   for(let xx=0;xx<p.w;xx+=36){
     g.drawImage(im,0,0,sw,cut,p.x+xx,p.y,36,cut*2);
     for(let yy=cut*2;yy<p.h;yy+=bodyH*2)g.drawImage(body,0,0,body.naturalWidth,body.naturalHeight,p.x+xx,p.y+yy,36,bodyH*2);
   }
   g.fillStyle="rgba(4,10,19,.23)";g.fillRect(p.x,p.y+6,p.w,p.h-6);
   const gx=p.x<CFG.W/2?p.x+p.w-3:p.x;g.fillStyle="rgba(145,175,192,.30)";g.fillRect(gx,p.y,3,p.h);
   g.restore();
 }
 function terrain(g,p,t) {
   const side=p.x<CFG.W/2, x=side?p.x+p.w-30:p.x+2;
   // Area-specific visual elements set into actual solid wall masses, not misleading platforms.
   const key=["vine","pipe","chain","girder","cloud_trim","vine","cloud_trim","chain"][p.region];g.save();g.beginPath();g.rect(p.x,p.y,p.w,p.h);g.clip();
   for(let y=p.y+28;y<p.y+p.h-25;y+=58){const im=Art.img["detail_"+p.region];if(im){g.save();g.imageSmoothingEnabled=false;g.globalAlpha=.8;g.drawImage(im,x-2,y,32,32);g.restore();}else draw(g,key,x,y,28,28,.65);}
   if(p.region===3)draw(g,"signal",x,p.y+7,28,28,.95);
   if(p.region===1)draw(g,"pipe",x,p.y+6,28,28,.8);
   g.restore();if((p.region===0||p.region===5)&&!p.structure?.includes("wall")&&!p.structure?.includes("side")&&p.w>=70)draw(g,"fern",p.x+(side?12:p.w-36),p.y-28,30,30,.65);
 }
 function structureBack(g,cam,t){
  // Dark insets and region trim behind physical ceilings, walls and ledges; no fake collision.
  for(const z of World.structures||[]){
   if(z.y+z.h<cam-30||z.y>cam+CFG.H+30)continue;
   const r=z.region,R=REGIONS[r],c=z.kind==="cave"||z.kind==="alcove"||z.kind==="route-cave";g.save();
   if(c){
    const grd=g.createLinearGradient(z.x,z.y,z.x+z.w,z.y);
    const left=z.side===0;grd.addColorStop(0,left?"rgba(4,7,16,.92)":"rgba(8,12,20,.08)");grd.addColorStop(1,left?"rgba(8,12,20,.08)":"rgba(4,7,16,.92)");
    g.fillStyle=grd;g.fillRect(z.x,z.y,z.w,z.h);
    // Internal arches / ribbed pipes / wood braces, visually inset rather than a landing surface.
    const im=Art.img["detail_"+r];
    if(im){g.globalAlpha=.35;g.imageSmoothingEnabled=false;
     for(let x=z.x+24;x<z.x+z.w-15;x+=43)g.drawImage(im,x,z.y+24,30,Math.min(48,z.h-32));
     g.globalAlpha=1;}
    g.strokeStyle=R.edge;g.globalAlpha=.25;g.lineWidth=2;
    g.beginPath();g.moveTo(z.x+7,z.y+z.h-5);g.lineTo(z.x+7,z.y+35);g.lineTo(z.x+28,z.y+12);g.lineTo(z.x+z.w-15,z.y+12);g.stroke();
    g.globalAlpha=1;
   }else{
    // Non-solid passage highlights only within the frame; real columns are rendered separately.
    g.fillStyle="rgba(4,10,20,.25)";g.fillRect(z.x,z.y,z.w,z.h);
    g.strokeStyle=R.edge;g.globalAlpha=.15;g.setLineDash([5,6]);g.strokeRect(z.x+1,z.y+1,z.w-2,z.h-2);g.setLineDash([]);
   }
   g.restore();
  }
 }
 function structureTrim(g,p,t){
  if(!p.structure)return;
  const c=REGIONS[p.region].edge;
  g.save();g.imageSmoothingEnabled=false;
  if(p.structure.includes("roof")||p.structure==="ledge"){
   g.fillStyle="rgba(0,0,0,.65)";g.fillRect(p.x,p.y+p.h-3,p.w,3);
   const detail=Art.img["detail_"+p.region];
   if(detail&&p.w>56){for(let x=p.x+9;x<p.x+p.w-24;x+=47){g.globalAlpha=.75;g.drawImage(detail,x,p.y+p.h-20,21,20);}}
  }else if(p.structure==="pier"){
   g.strokeStyle=c;g.globalAlpha=.42;g.lineWidth=2;g.strokeRect(p.x+3,p.y+3,p.w-6,p.h-6);
  }
  g.restore();
 }
 return {draw,terrain,wall,structureBack,structureTrim};
})();





