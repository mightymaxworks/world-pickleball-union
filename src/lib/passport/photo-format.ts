// Store only small, square, baseline JPEGs prepared by the browser's canvas.
// Strip all APP and comment segments (including EXIF, location and thumbnails)
// again at the trust boundary. No arbitrary files, original uploads or URLs.
export const PLAYER_PHOTO_SIZE=384;
export const PLAYER_PHOTO_MAX_BYTES=96*1024;
export const PLAYER_PHOTO_SOURCE_LIMIT=12*1024*1024;
export function cleanPlayerJpeg(bytes:Uint8Array):Uint8Array|null {
  const n=bytes.length;
  if(n<32||n>PLAYER_PHOTO_MAX_BYTES||bytes[0]!==0xff||bytes[1]!==0xd8)return null;
  const chunks:Uint8Array[]=[bytes.subarray(0,2)];
  let i=2, frame=false, quant=false, huffman=false;
  while(i+3<n){
    const start=i;
    if(bytes[i++]!==0xff)return null;
    const marker=bytes[i++];
    if(marker===0x00||marker===0xff)return null;
    const length=bytes[i]*256+bytes[i+1];
    if(length<2||i+length>n)return null;
    const end=i+length;
    if(marker===0xc0){
      if(frame||length!==17||bytes[i+2]!==8||
        bytes[i+3]*256+bytes[i+4]!==PLAYER_PHOTO_SIZE||
        bytes[i+5]*256+bytes[i+6]!==PLAYER_PHOTO_SIZE||bytes[i+7]!==3)return null;
      frame=true;
    }else if(marker===0xdb){quant=true;}
    else if(marker===0xc4){huffman=true;}
    else if(marker===0xdd){if(length!==4)return null;}
    else if(marker===0xda){
      if(!frame||!quant||!huffman||length!==12||bytes[i+2]!==3)return null;
      // Canvas baseline JPEGs use one interleaved scan. Require terminal EOI,
      // allowing escaped FF bytes and restart markers but no trailing payload.
      let scan=end;
      while(scan<n-1){
        if(bytes[scan++]!==0xff)continue;
        const next=bytes[scan++];
        if(next===0||next>=0xd0&&next<=0xd7)continue;
        if(next!==0xd9||scan!==n||scan-end<=2)return null;
        chunks.push(bytes.subarray(start,scan));
        const cleaned=new Uint8Array(chunks.reduce((sum,c)=>sum+c.length,0));
        let offset=0;for(const chunk of chunks){cleaned.set(chunk,offset);offset+=chunk.length;}
        return cleaned;
      }
      return null;
    }else if(marker>=0xe0&&marker<=0xef||marker===0xfe){
      i=end;continue;
    }else return null;
    chunks.push(bytes.subarray(start,end));i=end;
  }
  return null;
}
