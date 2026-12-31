import * as T from 'three'
import {random} from '../maps/schema'
import {plateSize,wallZ} from '../maps/range'

// One print repeated across three lanes. Each 30 px square represents
// exactly 100 mm. The bull is at standing eye height, with room above it
// for a sustained burst. Mipmaps keep the fine lines stable while moving.
export function patternBoard(){
  const print=document.createElement('canvas'),s=1080
  print.width=print.height=s
  const g=print.getContext('2d')!,rand=random(772)
  const navy='#163548',steel='#73929c',orange='#fc612c',white='#ecf4ed',teal='#036d79'
  const rect=(x:number,y:number,w:number,h:number,c:string)=>{
    g.fillStyle=c;g.fillRect(x,y,w,h)
  }
  const text=(t:string,x:number,y:number,size:number,c:string,align:CanvasTextAlign='center')=>{
    g.fillStyle=c;g.font='900 '+size+'px "Arial Black", Arial, sans-serif'
    g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y)
  }
  const ring=(x:number,y:number,r:number,c:string,w:number)=>{
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke()
  }
  rect(0,0,s,s,'#102838')
  rect(18,22,1044,1034,'#678895')
  rect(23,27,1034,1024,navy)
  rect(39,43,1002,992,'#dae5e0')
  const pixels=g.getImageData(39,43,1002,992)
  for(let i=0;i<pixels.data.length;i+=4){
    const tint=(rand()-.5)*10
    for(let j=0;j<3;j++)pixels.data[i+j]+=tint
  }
  g.putImageData(pixels,39,43)
  for(let k=-15;k<=15;k++){
    const bold=k%5===0,w=bold?3:2,c=bold?'#89a6ab':'#b5c9c7'
    rect(540+k*30-w*.5,120,w,870,c)
    if(k>=-12)rect(90,630-k*30-w*.5,900,w,c)
    const tick=bold?19:10
    rect(540+k*30-1.5,990,3,tick,navy)
    if(k>=-12)for(const x of [90-tick,990])rect(x,630-k*30-1.5,tick,3,navy)
  }
  rect(90,149,900,2,'#b5c9c7')
  rect(90,120,900,7,navy)
  rect(90,990,900,4,navy)
  rect(90,67,11,36,orange)
  text('BS   /   RECOIL TEST',119,87,33,navy,'left')
  text('100 mm',980,88,29,navy,'right')
  for(let i=0;i<7;i++)rect(672+i*15,76,i%3===0?10:5,24,teal)
  for(let i=-2;i<=3;i++)if(i){
    rect(923,610-i*150,62,40,white)
    text(String(i*50),954,631-i*150,22,navy)
  }
  for(const sign of [-1,1]){
    for(let k=0;k<3;k++)rect(540+sign*(363-k*25)-7,143,14,45,k===0?orange:steel)
    rect(540+sign*333-43,934,86,36,navy)
    text(sign>0?'R':'L',540+sign*333,954,26,white)
    for(const y of [55,1023])ring(540+sign*489,y,7,navy,5)
  }
  // An interrupted cross leaves the centre visible through an optic.
  g.save();g.translate(540,630)
  for(const r of [60,150,300])ring(0,0,r,r===150?teal:navy,r===150?8:4)
  ring(0,0,292,navy,2)
  for(let i=0;i<4;i++){
    rect(-3,-330,6,238,navy)
    rect(-6,-180,12,64,teal)
    rect(-4,-76,8,38,navy)
    for(let j=0;j<9;j++)rect(-8,-240+j*15,16,3,navy)
    g.rotate(Math.PI/2)
  }
  ring(0,0,30,orange,13)
  rect(-8,-8,16,16,navy)
  g.restore()
  const map=new T.CanvasTexture(print)
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.repeat.x=3;map.anisotropy=4
  const sheet=new T.Mesh(new T.PlaneGeometry(3*plateSize,plateSize),new T.MeshBasicMaterial({map}))
  sheet.rotation.y=Math.PI;sheet.position.set(0,.05+plateSize/2,wallZ-.001)
  return sheet
}
