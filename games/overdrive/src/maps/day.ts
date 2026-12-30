import { Builder, type Arena } from './schema'
import { dressPort } from './dayPort'
import { dressSummit } from './daySummit'
import { dressSakura } from './daySakura'
import { dressQuarry } from './dayQuarry'

/** Four combat spaces with distinct flanking routes and firing elevations. */
export function dayMaps():Arena[] { return [port(), summit(), sakura(), quarry()] }

function port():Arena {
  const b=new Builder({
    id:'port',name:'晴港码头',en:'PORT RUSH',
    desc:'穿过集装箱之间的通道，在吊臂下正面交锋。',
    tip:'从西侧双坡登上货台，压制中路。',
    size:[32,36],
    palette:{sky:0x308ee1,horizon:0xd2f4ff,fog:0xb4def4,sun:0xffefd1,ambient:0xe0f3ff,ground:0xabb9bf,accent:0xff772b,light:[-32,47,21],bounce:0xc7dce0},
    vista:[[12.7,6.9,16.8],[-1.4,4.1,-6.9],58],
    a:[[0,12.8],[-6.4,14.4],[6.1,15.3],[-13.3,12.7],[12.7,11.3],[3.7,9.9]],
    b:[[0,-9.6],[5.3,-14.2],[-6.4,-14.8],[12.9,-12.3],[-12.9,-11.8],[-3.5,-10.7]],
    sites:[[0,0],[-11.9,0],[12.1,-1.4]],
    pickups:[[-7.1,9.4],[12.4,-5.5],[6.1,-9.2],[-12.3,2.9]],
    pads:[[11.9,3.1,12.8]]
  })
  const orange=0xe0692c,blue=0x267d9e,slate=0x3e5d75
  // The postal gantry. A broad ramp at either end makes this a continuous route.
  b.solid(-12.65,0,5.5,10,2.4,0xc4d0d1,'panel')
  b.ramp(-12.65,7.6,5.5,5.2,2.4,'-z',slate)
  b.ramp(-12.65,-7.6,5.5,5.2,2.4,'+z',slate)
  b.solid(-14.55,-3.54,1.7,2.12,1.07,orange,'crate',2.4)
  // The sorting lanes. The central sightline is open from the very first spawn.
  b.solid(-6.05,3.4,3.1,5.2,2.65,blue,'cargo')
  b.solid(-3.43,5.12,2.14,1.76,1.08,0xe3c085,'crate')
  b.solid(5.4,5.85,4.6,2.8,2.55,orange,'cargo')
  b.solid(7,3.53,1.4,1.84,1.1,0xbed4d7,'crate')
  b.solid(4.35,0.6,1.9,1.95,1.12,0x7c9b9d,'crate')
  b.solid(-4.15,-1.6,2.1,1.94,1.12,0xdca058,'crate')
  b.solid(-5.1,-6.43,4.8,2.74,2.78,orange,'cargo')
  b.solid(7.6,-2.5,2.65,5.6,2.82,0x297395,'cargo')
  b.solid(4.84,-4.42,2.87,1.76,1.13,0xbcccd1,'crate')
  // Reset pockets are off the long axis, with an open outer bypass.
  b.solid(-9.7,13.75,2.55,3.5,2.3,0xdb792f,'cargo')
  b.solid(9.1,11.8,2.45,4.1,1.18,slate,'metal')
  b.solid(-9.4,-13.56,2.4,4.2,1.17,slate,'metal')
  b.solid(9.54,-12.3,2.65,4.5,2.55,0xd57134,'cargo')
  b.solid(13.99,7.2,3.92,1.9,1.19,0xe4b365,'crate')
  b.solid(13.98,-8.3,3.95,1.9,1.23,0x497d90,'crate')
  dressPort(b)
  return b.done()
}

function summit():Arena {
  const b=new Builder({
    id:'summit',name:'白峰阵列',en:'WHITE ARRAY',
    desc:'架空连桥横跨雪道，雷达站下暗藏伏击路线。',
    tip:'东侧高架接通主台，西边雪道可绕后。',
    size:[44,48],
    palette:{sky:0x427abc,horizon:0xd7e8f6,fog:0xc5d8ea,sun:0xffefd9,ambient:0xd5efff,ground:0xc6d4da,accent:0xff6625,light:[29,39,-20],bounce:0xb6cbea},
    vista:[[-17.45,8.5,18.5],[2.4,4.8,-5.7],59],
    a:[[0,18.6],[-9.8,20.9],[7.75,19.1],[17.2,17.4],[-17.4,16.8],[5.45,12.2],[-12.2,12.8]],
    b:[[1.3,-18.7],[10.7,-20.3],[-8.6,-19.5],[-18.1,-16.5],[18.7,-17.9],[-6.6,-11.6],[9.45,-15]],
    sites:[[0,0],[-14.6,-1.3],[15.95,0]],
    pickups:[[-17.8,10.4],[9.4,0],[-13.6,-14.2],[-8.8,0.9],[17.3,-12.1],[16.1,11.6]],
    pads:[[-6.9,-1.3,14.6],[10.7,4.6,14.6],[10.45,-4.45,14.6]]
  })
  const ice=0xa9c2d0,dark=0x344e6a,red=0xe15830,yellow=0xffb73b
  // The raised switchyard and its two transverse approaches.
  b.solid(0,0,10.4,9,3.55,ice,'metal')
  b.ramp(0,7.4,5.6,5.8,3.55,'-z',dark)
  b.ramp(0,-7.4,5.6,5.8,3.55,'+z',dark)
  b.solid(8.6,0,6.8,4.8,0.48,0x688296,'metal',3.07)
  b.solid(16.25,0,8.5,9.4,3.55,0xaabdc7,'panel')
  b.ramp(16.4,7.6,5.6,5.8,3.55,'-z',dark)
  b.ramp(16.4,-7.6,5.6,5.8,3.55,'+z',dark)
  b.solid(-4.32,2.95,1.65,2.7,1.05,red,'metal',3.55)
  b.solid(4.1,-3.4,1.95,1.86,1.1,yellow,'crate',3.55)
  b.solid(12.77,3.14,1.5,2.68,1.15,red,'metal',3.55)
  b.solid(19.37,-2.6,1.95,3.55,2.35,dark,'panel',3.55)
  // Side valley. The fuel tanks are long enough to break fire from the bridge.
  b.solid(-9.3,6.62,5.9,3.76,3.8,dark,'panel')
  b.solid(-10.45,-6.7,3.2,7.35,3.55,0x7898ab,'metal')
  b.solid(-6.77,-7.86,4.16,2.16,1.13,yellow,'crate')
  b.solid(-18.65,5.52,5.2,2.56,2.65,red,'cargo')
  b.solid(-18.5,-7.28,5.04,2.85,2.4,0x356792,'cargo')
  b.solid(-19.85,-0.4,2.5,2.6,1.15,0xb7c9cf,'crate')
  b.solid(-9.3,-1.37,2.5,2.4,1.18,0xd9642e,'crate')
  // Shielded access ramps and compact weather shelters.
  b.solid(7.2,7.78,3.9,4.54,3.03,0xc7d7e2,'panel')
  b.solid(8.32,-8.8,5.1,3.63,2.9,0xea612c,'cargo')
  b.solid(4.45,-8.84,2.64,2.48,1.1,ice,'crate')
  b.solid(12.12,15.5,3.71,5.8,3.13,0x536e88,'metal')
  b.solid(14.1,-16.6,3.17,5.6,3.06,0x566c85,'metal')
  b.solid(-5.8,15.14,5.91,3.18,2.55,0xe26027,'cargo')
  b.solid(-4.64,-15.44,5.82,2.96,2.55,0x3a7897,'cargo')
  b.solid(3.94,15.31,4.49,1.65,1.04,ice,'metal')
  b.solid(4.3,-14.65,3.61,1.8,1.05,yellow,'crate')
  b.solid(-14.01,17.61,3.27,4.5,2.6,ice,'panel')
  b.solid(-14.25,-18.65,3.1,3.08,1.15,red,'crate')
  dressSummit(b)
  return b.done()
}

function sakura():Arena {
  const b=new Builder({
    id:'sakura',name:'樱庭回廊',en:'PETAL CIRCUIT',
    desc:'穿行于花影和朱门之间，两座茶台隔庭相望。',
    tip:'两侧茶台上的传送门直通对面回廊。',
    size:[46,46],
    palette:{sky:0x648fd4,horizon:0xffe9da,fog:0xe4cfed,sun:0xffe6bd,ambient:0xdce6ff,ground:0xc3b5ac,accent:0xe94e62,light:[-32,49,-23],bounce:0xf5ccce},
    vista:[[14.7,5.2,19.7],[-3.4,3.0,-4.8],63],
    a:[[0,18.3],[-8.9,19.3],[9.7,18.8],[-18.8,18.6],[19.3,17.5],[5.9,11.35],[-13.4,10.8]],
    b:[[0,-17.7],[8.9,-19.3],[-9.7,-18.8],[18.8,-18.6],[-19.3,-17.5],[-5.9,-11.35],[13.4,-10.8]],
    sites:[[0,0],[-16.2,0.36],[16.2,-0.36]],
    pickups:[[-8.6,3.2],[-6.7,-8.65],[8.6,-3.2],[6.7,8.65],[-18.7,13],[18.7,-13]],
    gates:[[[-17.1,5.9],[17.1,-5.9]]]
  })
  const red=0xad3835,bone=0xebe0cd,wood=0x885045,blue=0x426372,rock=0x7e8586
  for(const s of [-1,1]){
    // A courtyard threshold. The beams clear normal jumps with room to spare.
    for(const j of [-1,1]) b.solid(4.55*j,7.18*s,1.05,1.04,5.24,red,'plain')
    b.solid(-s*16.85,s*1.95,7.6,13.3,2.2,rock,'stone')
    b.ramp(-s*16.85,-s*7.16,6.1,4.92,2.2,s>0?'+z':'-z',wood)
    b.ramp(-s*11.13,s*5.2,3.84,3.9,2.2,s>0?'-x':'+x',wood)
    b.solid(-s*19.7,s*2.9,1.82,3.9,1.1,blue,'stone',2.2)
    b.solid(-s*14.2,-s*3.6,2.16,2.04,1.02,red,'metal',2.2)
    // Offset garden walls deny a single continuous lateral sightline.
    b.solid(-s*7.6,-s*2.92,4.75,2.1,2.95,bone,'stone')
    b.solid(-s*10.76,-s*1.45,1.57,5.04,2.94,bone,'stone')
    b.solid(s*7.24,s*0.12,3.69,1.95,1.07,blue,'stone')
    b.solid(s*9.52,s*10.68,2.32,6.15,3.3,bone,'stone')
    b.solid(s*13.08,s*12.68,4.8,2.14,1.1,rock,'stone')
    b.solid(-s*7.84,s*11.61,4.6,2.35,1.11,red,'metal')
    b.solid(-s*12.88,s*15.6,3.32,3.1,3.56,wood,'panel')
    b.solid(s*4.08,s*15.72,4.72,1.98,2.8,bone,'stone')
    b.solid(-s*3.44,s*15.7,2.44,1.95,1.09,blue,'stone')
    b.solid(s*21.44,s*7.17,2.7,2.64,2.75,bone,'stone')
    b.solid(s*15.3,s*18.96,2.49,3.14,1.07,wood,'crate')
  }
  dressSakura(b)
  return b.done()
}

function quarry():Arena {
  const b=new Builder({
    id:'quarry',name:'赤岩矿脉',en:'RED QUARRY',
    desc:'窄轨穿过矿坑，峡壁上的吊台俯瞰整条铁路。',
    tip:'借中央弹射板跳上西侧高台，截断铁轨。',
    size:[52,52],
    palette:{sky:0x6f8db6,horizon:0xffbb83,fog:0xf2b887,sun:0xffda9e,ambient:0xc3dfff,ground:0xb98665,accent:0xffb626,light:[-42,31,6],bounce:0xdca982},
    vista:[[19.3,8.9,21.7],[-3.6,4.45,-9.8],58],
    a:[[5.7,21.8],[-4.9,21.9],[15.7,21.9],[-16.4,21.2],[-21.7,14.8],[22.2,13.64],[5.45,14.5],[-12.25,13.45]],
    b:[[-4.75,-21.6],[4.95,-21.7],[-15.1,-21.05],[16.61,-21.9],[21.37,-14.75],[-23.65,-16.6],[-6.1,-13.34],[13.55,-12.85]],
    sites:[[0,0],[-13.9,-1.65],[14.3,3.1]],
    pickups:[[-21.35,3.56],[-12.14,-4.72],[20.85,-4.58],[14.65,6.67],[-5.55,9.05],[6.7,-9.9],[-5.45,-17.44],[11.2,17.95]],
    pads:[[-4.15,0.66,15.2],[7.1,-2.98,13.6],[21.2,6.3,13.6]]
  })
  const ore=0xa85c43,iron=0x475561,ochre=0xe79734,cool=0x327d85
  // Western switchback. The lip towards the tracks is high and deliberately exposed.
  b.solid(-12.52,-1.45,12.3,10.96,3.8,0xb46646,'stone')
  b.ramp(-14.1,7.51,6.08,6.96,3.8,'-z',iron)
  b.ramp(-10.18,-10.4,6.3,6.94,3.8,'+z',iron)
  b.solid(-7.77,2.68,2.69,2.59,1.05,ochre,'crate',3.8)
  b.solid(-17.36,-4.84,2.46,3.72,2.5,cool,'cargo',3.8)
  b.solid(-8.02,-4.7,3.15,2.17,1.07,iron,'metal',3.8)
  b.solid(-22.3,-3.82,7.26,3.9,.55,iron,'metal',3.25)
  b.solid(-18.62,10.8,2.96,4.01,2.75,ore,'stone')
  b.solid(-21.4,-9.34,4.1,5.1,3.26,ore,'stone')
  b.solid(-15.34,-11.22,3.98,3.53,1.15,ochre,'crate')
  b.solid(-23.98,-2.37,3.28,3.2,1.14,iron,'metal')
  // A lower loading platform with a ramp facing the tracks and a second towards the blind side.
  b.solid(14.33,3.37,9.5,11.62,2.7,0x747d80,'metal')
  b.ramp(7.21,3.68,4.74,5.03,2.7,'+x',iron)
  b.ramp(15.4,-5.13,5.45,5.38,2.7,'+z',iron)
  b.solid(10.86,7.93,2.54,2.24,1.13,ochre,'crate',2.7)
  b.solid(17.87,0.41,2.31,4.38,2.8,iron,'panel',2.7)
  b.solid(10.75,-1.38,2.25,1.99,1.06,cool,'metal',2.7)
  b.solid(18.4,11.45,3.36,4.46,3.31,ore,'stone')
  b.solid(22.29,0.2,3.65,3.89,1.18,cool,'crate')
  b.solid(10.26,-7.11,3.66,4.99,2.77,ochre,'cargo')
  b.solid(19.71,-10.2,4.94,2.65,2.2,0x8d503b,'stone')
  // The cars break the long line. The high ground can fire down on either side of each car.
  for(const s of [-1,1]){
    b.solid(0,9.91*s,3.28,6.47,2.43,iron,'plain')
    b.solid(3.05*s,12.04*s,2.82,2.21,1.15,ochre,'crate')
    b.solid(-2.62*s,7.85*s,1.96,2.35,1.14,cool,'crate')
    b.solid(10.05*s,s<0?-17.5:14.25,5.66,2.59,2.84,cool,'cargo')
    b.solid(-9.13*s,16.8*s,3.94,5.25,3.27,ore,'stone')
    b.solid(1.25*s,18.66*s,4.15,2.37,1.12,iron,'metal')
    b.solid(19.55*s,19.11*s,4.17,3.99,2.93,ochre,'cargo')
    b.solid(-17.67*s,16.95*s,5.83,2.71,1.07,iron,'metal')
    b.solid(-12.33*s,21.54*s,2.24,2.58,1.22,ochre,'crate')
  }
  dressQuarry(b)
  return b.done()
}

