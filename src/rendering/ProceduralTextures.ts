import * as THREE from 'three';

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 14, 24, 0.55)');
  grad.addColorStop(0.55, 'rgba(12, 14, 24, 0.22)');
  grad.addColorStop(1, 'rgba(12, 14, 24, 0.0)');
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
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = even ? '#f2ece1' : '#dde3e8';
      ctx.fillRect(x * tile, y * tile, tile, tile);

      // Subtle terrazzo speckles
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = even ? 'rgba(180,165,145,0.22)' : 'rgba(130,145,160,0.2)';
        const sx = x * tile + ((i * 37 + x * 19) % (tile - 10)) + 5;
        const sy = y * tile + ((i * 53 + y * 29) % (tile - 10)) + 5;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Grout lines
  ctx.strokeStyle = '#c4c8cf';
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
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c9935b';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const shade = (row % 3) * 8 - 8;
    ctx.fillStyle = `rgb(${198 + shade}, ${144 + shade}, ${90 + shade})`;
    ctx.fillRect(0, row * plankH, 512, plankH - 2);

    // Subtle grain streaks
    ctx.strokeStyle = 'rgba(110, 68, 32, 0.14)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 5; g++) {
      const gy = row * plankH + 10 + g * 11;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (g % 2 === 0 ? 3 : -3), 340, gy - 2, 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(0, (row + 1) * plankH - 2, 512, 2);
    const offset = (row % 2) * 256 + 120;
    ctx.fillRect(offset % 512, row * plankH, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBacksplashTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const h = 256 / rows;
  const w = 64;
  ctx.strokeStyle = '#d8d4cb';
  ctx.lineWidth = 2;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (w / 2);
    for (let c = -1; c < 5; c++) {
      ctx.fillStyle = (r + c) % 3 === 0 ? '#eef2f0' : '#faf7f0';
      ctx.fillRect(c * w + shift + 1, r * h + 1, w - 2, h - 2);
      ctx.strokeRect(c * w + shift, r * h, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRugTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e76f51';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f4a261';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 220, 220);

  ctx.strokeStyle = '#264653';
  ctx.lineWidth = 8;
  ctx.strokeRect(42, 42, 172, 172);

  // Diagonal woven stripes
  ctx.fillStyle = 'rgba(255, 245, 228, 0.25)';
  for (let i = 56; i < 200; i += 24) {
    ctx.fillRect(56, i, 144, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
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
