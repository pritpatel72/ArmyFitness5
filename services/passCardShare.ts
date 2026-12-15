import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { buildGymPassMessage } from '../components/members/MemberPassCard';
import { daysLeft, Member, statusOf } from '../types';
import { openWhatsAppMessage } from './whatsapp';

export type SharePassCardInput = {
  cardRef: RefObject<ComponentRef<typeof View> | null>;
  member: Member;
  gymName?: string;
  threshold?: number;
  whatsappType?: 'whatsapp' | 'business';
};

export type SharePassCardResult = {
  sharedImage: boolean;
  copiedCaption: boolean;
  caption: string;
};

const formatCardDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function loadCanvasImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src || typeof window === 'undefined') return null;

  let objectUrl: string | null = null;
  let loadSrc = src;

  try {
    if (src.startsWith('http://') || src.startsWith('https://')) {
      const res = await fetch(src, { mode: 'cors' });
      if (res.ok) {
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        loadSrc = objectUrl;
      }
    }
  } catch {
    loadSrc = src;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = loadSrc;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

async function renderWebPassBlob(
  cardRef: RefObject<ComponentRef<typeof View> | null>,
  member: Member,
  gymName: string,
  threshold: number
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 580;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rawLogo = require('../assets/images/logo.png') as unknown;
  const domImgs = (cardRef.current as unknown as HTMLElement | null)?.querySelectorAll?.('img');
  const logoSrc =
    (typeof rawLogo === 'string' ? rawLogo : (rawLogo as { uri?: string })?.uri) ||
    domImgs?.[0]?.getAttribute('src') ||
    undefined;
  const photoSrc =
    member.photo ||
    (domImgs && domImgs.length > 1 ? domImgs[1]?.getAttribute('src') || undefined : undefined);

  const [logoImg, memberImg] = await Promise.all([
    loadCanvasImage(logoSrc),
    loadCanvasImage(photoSrc),
  ]);

  const dl = daysLeft(member.end);
  const st = statusOf(member, threshold);
  const statusColor = st === 'Active' ? '#10B981' : st === 'Expired' ? '#EF4444' : '#F59E0B';
  const daysLabel =
    dl < 0
      ? `${Math.abs(dl)} ${Math.abs(dl) === 1 ? 'day' : 'days'} overdue`
      : dl === 0
        ? 'Expires today'
        : `${dl} ${dl === 1 ? 'day' : 'days'} left`;

  // Clean White card clipped to rounded corners
  ctx.save();
  roundedRect(ctx, 2, 2, 956, 576, 36);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 960, 580);

  // Bondi Blue top header bar
  ctx.fillStyle = '#0095C8';
  ctx.fillRect(0, 0, 960, 114);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 30px sans-serif';
  ctx.fillText(gymName, 44, 56);

  ctx.fillStyle = '#EAF7FC';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('Gym Membership Pass', 44, 86);

  // Circular logo badge on header right
  ctx.save();
  ctx.beginPath();
  ctx.arc(882, 57, 36, 0, Math.PI * 2);
  ctx.fillStyle = '#102A43';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.clip();
  if (logoImg) {
    drawCoverImage(ctx, logoImg, 846, 21, 72, 72);
  }
  ctx.restore();

  // Circular member photo on left
  const photoCx = 108;
  const photoCy = 212;
  const photoR = 62;
  ctx.save();
  ctx.beginPath();
  ctx.arc(photoCx, photoCy, photoR, 0, Math.PI * 2);
  ctx.fillStyle = '#EAF7FC';
  ctx.fill();
  ctx.clip();
  if (memberImg) {
    drawCoverImage(ctx, memberImg, photoCx - photoR, photoCy - photoR, photoR * 2, photoR * 2);
  } else {
    const initials = member.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
    ctx.fillStyle = '#0095C8';
    ctx.font = '800 38px sans-serif';
    const tw = ctx.measureText(initials || '?').width;
    ctx.fillText(initials || '?', photoCx - tw / 2, photoCy + 14);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(photoCx, photoCy, photoR, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0, 149, 200, 0.4)';
  ctx.stroke();

  // Member name, ID, phone
  ctx.fillStyle = '#102A43';
  ctx.font = '800 36px sans-serif';
  ctx.fillText(member.name, 196, 198, 520);

  ctx.fillStyle = '#738391';
  ctx.font = '600 22px sans-serif';
  ctx.fillText(`ID: ${member.memberCode || member.id.slice(0, 10)}`, 196, 234);

  ctx.fillStyle = '#738391';
  ctx.font = '500 20px sans-serif';
  ctx.fillText(member.phone, 196, 264);

  // Status pill on right
  const statusText = st.toUpperCase();
  ctx.font = '800 18px sans-serif';
  const pillW = Math.max(116, ctx.measureText(statusText).width + 38);
  const pillX = 916 - pillW;
  roundedRect(ctx, pillX, 186, pillW, 40, 20);
  ctx.fillStyle = `${statusColor}1F`;
  ctx.fill();
  ctx.fillStyle = statusColor;
  ctx.fillText(statusText, pillX + 20, 212);

  // Divider 1
  ctx.fillStyle = '#E3EBF0';
  ctx.fillRect(44, 304, 872, 2);

  // PLAN row
  ctx.fillStyle = '#738391';
  ctx.font = '700 20px sans-serif';
  ctx.fillText('PLAN', 44, 356);

  ctx.fillStyle = '#102A43';
  ctx.font = '800 26px sans-serif';
  const planW = ctx.measureText(member.plan).width;
  ctx.fillText(member.plan, 916 - planW, 356);

  // Divider 2
  ctx.fillStyle = '#E3EBF0';
  ctx.fillRect(44, 390, 872, 2);

  // START & EXPIRY columns
  ctx.fillStyle = '#738391';
  ctx.font = '700 18px sans-serif';
  ctx.fillText('START', 44, 434);
  ctx.fillText('EXPIRY', 500, 434);

  ctx.fillStyle = '#102A43';
  ctx.font = '800 26px sans-serif';
  ctx.fillText(formatCardDate(member.start), 44, 474);

  ctx.fillStyle = '#0095C8';
  ctx.font = '800 26px sans-serif';
  ctx.fillText(formatCardDate(member.end), 500, 474);

  // Footer mist bar
  ctx.fillStyle = '#EAF7FC';
  ctx.fillRect(0, 514, 960, 66);
  ctx.fillStyle = '#E3EBF0';
  ctx.fillRect(0, 514, 960, 2);

  ctx.fillStyle = statusColor;
  ctx.font = '800 20px sans-serif';
  ctx.fillText(daysLabel, 44, 554);

  ctx.fillStyle = '#102A43';
  ctx.font = '800 18px sans-serif';
  const brand = 'THE ARMY FITNESS';
  ctx.fillText(brand, 916 - ctx.measureText(brand).width, 554);

  ctx.restore();

  // Outer subtle border
  roundedRect(ctx, 2, 2, 956, 576, 36);
  ctx.strokeStyle = '#E3EBF0';
  ctx.lineWidth = 3;
  ctx.stroke();

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function shareGymPassCard({
  cardRef,
  member,
  gymName = 'The Army Fitness',
  threshold = 7,
}: SharePassCardInput): Promise<SharePassCardResult> {
  const caption = buildGymPassMessage(member, gymName);
  const copiedCaption = await Clipboard.setStringAsync(caption).catch(() => false);
  const blob = await renderWebPassBlob(cardRef, member, gymName, threshold);

  if (blob && typeof File !== 'undefined' && typeof navigator !== 'undefined') {
    const file = new File([blob], `gym-pass-${member.memberCode || member.id.slice(0, 8)}.png`, {
      type: 'image/png',
    });

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: caption });
      return { sharedImage: true, copiedCaption, caption };
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  await openWhatsAppMessage(member.phone, caption);
  return { sharedImage: false, copiedCaption, caption };
}
