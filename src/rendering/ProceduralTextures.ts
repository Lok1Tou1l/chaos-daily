import * as THREE from 'three';

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(14, 12, 26, 0.56)');
  grad.addColorStop(0.55, 'rgba(14, 12, 26, 0.22)');
  grad.addColorStop(1, 'rgba(14, 12, 26, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createKitchenTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const tile = 128;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const tint = ((x * 3 + y * 5) % 3) * 4;
      ctx.fillStyle = `rgb(${240 - tint}, ${212 - tint}, ${188 - tint})`;
      ctx.fillRect(x * tile, y * tile, tile, tile);

      // Soft warm ceramic glaze highlight
      ctx.fillStyle = 'rgba(255, 248, 238, 0.16)';
      ctx.fillRect(x * tile + 4, y * tile + 4, tile - 8, 10);
    }
  }

  ctx.strokeStyle = '#c9a68b';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * tile, 0);
    ctx.lineTo(i * tile, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i * tile);
    ctx.lineTo(512, i * tile);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.5, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c4864b';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const shade = (row % 3) * 8 - 8;
    ctx.fillStyle = `rgb(${194 + shade}, ${134 + shade}, ${76 + shade})`;
    ctx.fillRect(0, row * plankH, 512, plankH - 2);

    ctx.strokeStyle = 'rgba(105, 62, 28, 0.16)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 5; g++) {
      const gy = row * plankH + 10 + g * 11;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (g % 2 === 0 ? 3 : -3), 340, gy - 2, 512, gy);
      ctx.stroke();
    }

    ctx.fillStyle = '#855024';
    ctx.fillRect(0, (row + 1) * plankH - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBacksplashTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f6efe6';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const h = 256 / rows;
  const w = 64;
  ctx.strokeStyle = '#dfd3c5';
  ctx.lineWidth = 2;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (w / 2);
    for (let c = -1; c < 5; c++) {
      ctx.fillStyle = (r + c) % 3 === 0 ? '#f0e6da' : '#faf4ec';
      ctx.fillRect(c * w + shift + 1, r * h + 1, w - 2, h - 2);
      ctx.strokeRect(c * w + shift, r * h, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRugTexture(maxAnisotropy: number): THREE.CanvasTexture {
  // Blue-grey geometric diamond/chevron rug matching reference dining table rug
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c7498';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#c5cadb';
  ctx.lineWidth = 10;
  const step = 64;
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y - 24);
      ctx.lineTo(x + 24, y);
      ctx.lineTo(x, y + 24);
      ctx.lineTo(x - 24, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.strokeStyle = '#4f5678';
  ctx.lineWidth = 18;
  ctx.strokeRect(10, 10, 492, 492);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStripedRugTexture(
  c1: string,
  c2: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const h = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(0, i * h, 256, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createChalkboardPosterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#25232e';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#d49a6a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 308);

  // Cute crown doodle
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(96, 72);
  ctx.lineTo(104, 46);
  ctx.lineTo(128, 62);
  ctx.lineTo(152, 46);
  ctx.lineTo(160, 72);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOOD', 128, 134);
  ctx.fillText('VIBES', 128, 186);
  ctx.fillText('ONLY', 128, 238);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGameOnPosterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b1826';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#332d47';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 310);

  ctx.fillStyle = '#d8b4fe';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GAME', 128, 92);
  ctx.fillText('ON', 128, 148);

  // Gamepad silhouette
  ctx.fillStyle = '#c4b5fd';
  ctx.beginPath();
  ctx.roundRect(62, 185, 132, 68, 26);
  ctx.fill();
  ctx.fillStyle = '#1b1826';
  ctx.fillRect(82, 212, 24, 8);
  ctx.fillRect(90, 204, 8, 24);
  ctx.beginPath();
  ctx.arc(158, 210, 6, 0, Math.PI * 2);
  ctx.arc(170, 222, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPizzaBoxTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7ccb0';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PIZZA', 128, 66);

  ctx.beginPath();
  ctx.moveTo(128, 92);
  ctx.lineTo(180, 198);
  ctx.lineTo(76, 198);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(128, 108);
  ctx.lineTo(164, 186);
  ctx.lineTo(92, 186);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLabelTexture(
  title: string,
  bgColor: string,
  accentColor: string,
  textColor = '#1f2937',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 108, 256, 20);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
