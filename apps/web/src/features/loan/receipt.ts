import { art } from '@/assets';

/** Draws a receipt and saves it as a picture, so it works on every phone without another program. */
export async function saveReceipt({ title, total, rows, note, name }: { title: string; total: [string, string]; rows: [string, string][]; note: string; name: string }) {
  const W = 720, PAD = 48, LINE = 56;
  const canvas = document.createElement('canvas');
  const scale = 2;
  const height = PAD * 2 + 200 + rows.length * LINE + 70;
  canvas.width = W * scale;
  canvas.height = height * scale;
  const c = canvas.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const color = (token: string) => css.getPropertyValue(token).trim();
  const font = getComputedStyle(document.body).fontFamily;
  await document.fonts.ready;
  c.scale(scale, scale);
  c.fillStyle = color('--ev-white');
  c.fillRect(0, 0, W, height);
  const write = (text: string, x: number, y: number, size: number, weight: number, tone: string, align: CanvasTextAlign = 'left') => {
    c.font = `${weight} ${size}px ${font}`;
    c.fillStyle = color(tone);
    c.textAlign = align;
    c.fillText(text, x, y, W - PAD * 2);
  };
  const logo = new Image();
  logo.src = art.logo;
  await logo.decode();
  c.drawImage(logo, PAD, PAD, 200, (200 * logo.naturalHeight) / logo.naturalWidth);
  write(title, W - PAD, PAD + 28, 24, 600, '--ev-ink', 'right');
  c.fillStyle = color('--ev-mint');
  c.fillRect(PAD, PAD + 60, W - PAD * 2, 96);
  write(total[0], PAD + 24, PAD + 118, 24, 600, '--ev-forest');
  write(total[1], W - PAD - 24, PAD + 120, 34, 700, '--ev-forest', 'right');
  rows.forEach(([label, value], i) => {
    const y = PAD + 212 + i * LINE;
    write(label, PAD, y, 21, 400, '--ev-muted');
    write(value, W - PAD, y, 21, 600, '--ev-ink', 'right');
  });
  write(note, W / 2, height - PAD, 18, 400, '--ev-muted', 'center');
  const link = document.createElement('a');
  link.download = name + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}
