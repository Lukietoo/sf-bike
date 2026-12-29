import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function tile(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// One 24 m pavement tile. Keep granular wear in the albedo so it receives
// the same lighting and shadows as the painted lines.
export function asphalt(bridge: boolean) {
  return tile(1024, (ctx) => {
    const random = seededRandom(91);
    ctx.fillStyle = '#55575c';
    ctx.fillRect(0, 0, 1024, 1024);
    for (const side of [-1, 1]) {
      const edge = side === -1 ? 0 : 928;
      ctx.fillStyle = bridge ? '#67686a' : '#397764';
      ctx.fillRect(edge, 0, 96, 1024);
      ctx.fillStyle = '#efe9d9';
      ctx.fillRect(512 + side * 416 - 4, 0, 8, 1024);
      ctx.fillRect(512 + side * 208 - 4, 0, 8, 150);
      ctx.fillRect(512 + side * 208 - 4, 512, 8, 150);
      ctx.fillStyle = '#ffbf43';
      ctx.fillRect(512 + side * 8 - 3, 0, 6, 1024);
      for (const track of [64, 144, 272, 352]) {
        const x = 512 + side * track;
        const wear = ctx.createLinearGradient(x - 24, 0, x + 24, 0);
        wear.addColorStop(0, '#11111100');
        wear.addColorStop(0.5, '#11111136');
        wear.addColorStop(1, '#11111100');
        ctx.fillStyle = wear;
        ctx.fillRect(x - 24, 0, 48, 1024);
      }
      if (!bridge) {
        ctx.save();
        ctx.translate(edge + 48, 512);
        ctx.rotate(side === 1 ? 0 : Math.PI);
        ctx.strokeStyle = '#e5e8d9';
        ctx.lineWidth = 5;
        for (const y of [0, 24]) {
          ctx.beginPath();
          ctx.moveTo(-22, y + 14);
          ctx.lineTo(0, y);
          ctx.lineTo(22, y + 14);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = '#17151766';
      ctx.lineWidth = 0.6 + random();
      ctx.beginPath();
      let x = random() * 1024,
        y = random() * 1024;
      ctx.moveTo(x, y);
      for (let j = 0; j < 12; j++) ctx.lineTo((x += random() * 16 - 6), (y += random() * 9));
      ctx.stroke();
    }
    const frame = ctx.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < frame.data.length; i += 4) {
      const grain = (random() + random() - 1) * 54 - (random() < 0.04 ? 32 : 0);
      for (let c = i; c < i + 3; c++) frame.data[c] = frame.data[c]! + grain;
    }
    ctx.putImageData(frame, 0, 0);
  });
}

export function facade(glass: boolean) {
  return tile(512, (ctx) => {
    const random = seededRandom(glass ? 6 : 71);
    ctx.fillStyle = glass ? '#82919a' : '#e5d8ca';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) {
      ctx.fillStyle = '#00000036';
      ctx.fillRect(0, y, 512, 8);
      for (let x = 0; x < 512; x += 128) {
        const inset = glass ? 3 : 18;
        const w = 128 - 2 * inset;
        const h = glass ? 108 : 86;
        ctx.fillStyle = '#222831';
        ctx.fillRect(x + inset - 2, y + 12, w + 4, h + 8);
        const pane = ctx.createLinearGradient(0, y + 15, 0, y + h);
        pane.addColorStop(0, random() < 0.15 ? '#eac797' : '#86a5b3');
        pane.addColorStop(1, '#283549');
        ctx.fillStyle = pane;
        ctx.fillRect(x + inset, y + 18, w, h);
        ctx.fillStyle = 'rgba(23,31,33,' + random() * 0.65 + ')';
        ctx.fillRect(x + inset, y + 18, w, h);
        ctx.fillStyle = '#c8c4ba';
        ctx.fillRect(x + 63, y + 18, 3, h);
        ctx.fillRect(x + inset, y + 40, w, 2);
        if (!glass) {
          ctx.fillStyle = '#a59888';
          ctx.fillRect(x + 10, y + 104, 108, 8);
          ctx.fillStyle = '#fff0da';
          ctx.fillRect(x + 10, y + 103, 108, 3);
        }
      }
    }
  });
}
