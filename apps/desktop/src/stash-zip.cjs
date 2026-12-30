'use strict';
const fs = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { Transform, Writable } = require('node:stream');
const { createDeflateRaw, crc32 } = require('node:zlib');
const path = require('node:path');

// Stream local DEFLATE records, then append data descriptors and the central directory.
// All names come from the original display name, never from the private store path.
async function writeZip(target, rows) {
  const used = new Set(), directory = [];
  const file = await fs.promises.open(target, 'wx');
  let pos = 0, success = false;
  async function put(buf) {
    if (pos + buf.length >= 0xffffffff) throw Error('压缩包超过 4 GB，请分批压缩');
    let offset = 0;
    while (offset < buf.length) {
      const {bytesWritten} = await file.write(buf, offset, buf.length-offset, pos);
      if (!bytesWritten) throw Error('无法写入压缩包');
      pos += bytesWritten;
      offset += bytesWritten;
    }
  }
  try {
    for (const item of rows) {
      const parsed = path.parse(item.name);
      let label = item.name, i = 1;
      while (used.has(label.toLowerCase())) label = parsed.name + ' (' + i++ + ')' + parsed.ext;
      used.add(label.toLowerCase());
      const name = Buffer.from(label, 'utf8'), start = pos, dt = new Date(item.createdAt || Date.now());
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(0x808, 6); // UTF-8, lengths follow the data
      header.writeUInt16LE(8, 8);
      header.writeUInt16LE((dt.getHours()<<11)|(dt.getMinutes()<<5)|(dt.getSeconds()>>1), 10);
      header.writeUInt16LE(((Math.max(1980,Math.min(dt.getFullYear(),2107))-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate(), 12);
      header.writeUInt16LE(name.length, 26);
      await put(header);
      await put(name);
      const offset = pos;
      let crc = 0, len = 0;
      await pipeline(fs.createReadStream(item.file), new Transform({
        transform(chunk, _enc, done) {
          crc = crc32(chunk,crc);
          len += chunk.length;
          done(null,chunk);
        }
      }), createDeflateRaw({level:6}), new Writable({
        write(chunk,_enc,done) {put(chunk).then(()=>done(),done);}
      }));
      if (len !== item.size) throw Error('暂存文件大小发生变化，已取消压缩');
      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(crc,4);
      descriptor.writeUInt32LE(pos-offset,8);
      descriptor.writeUInt32LE(len,12);
      await put(descriptor);
      const center = Buffer.alloc(46);
      center.writeUInt32LE(0x02014b50, 0);
      center.writeUInt16LE(20,4);
      header.copy(center,6,4,14);
      descriptor.copy(center,16,4,16);
      center.writeUInt16LE(name.length,28);
      center.writeUInt32LE(start,42);
      directory.push(Buffer.concat([center,name]));
    }
    const start = pos;
    for (const center of directory) await put(center);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50,0);
    end.writeUInt16LE(rows.length,8);
    end.writeUInt16LE(rows.length,10);
    end.writeUInt32LE(pos-start,12);
    end.writeUInt32LE(start,16);
    await put(end);
    await file.sync();
    success = true;
  } finally {
    await file.close();
    if (!success) await fs.promises.unlink(target).catch(()=>{});
  }
}
module.exports = {writeZip};
