export const COMPANY_BRANDING_STORAGE_KEY = 'headflow:company-branding:v1';
export const MAX_COMPANY_LOGO_DATA_URL_LENGTH = 500_000;
export const MAX_LOGO_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface CompanyBranding {
  companyName: string;
  companyLogoDataUrl: string | null;
  companyLogoWidth: number | null;
  companyLogoHeight: number | null;
}

export interface ParsedLogoImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  excelExt: 'png' | 'jpeg';
}

const DATA_URL_IMAGE_RE = /^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_EXT_RE = /\.(png|jpe?g|webp|svg)$/i;
const ALLOWED_MIME_SET = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

/**
 * Validates and parses a base64 PNG/JPEG data URL suitable for ExcelJS and jsPDF embedding.
 */
export function parseLogoDataUrl(raw: string | null | undefined): ParsedLogoImage | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COMPANY_LOGO_DATA_URL_LENGTH) {
    return null;
  }
  const match = DATA_URL_IMAGE_RE.exec(trimmed);
  if (!match) return null;
  const isPng = match[1].toLowerCase() === 'png';
  return {
    dataUrl: trimmed,
    format: isPng ? 'PNG' : 'JPEG',
    excelExt: isPng ? 'png' : 'jpeg',
  };
}

/**
 * Proportionally fits natural dimensions inside a target bounding box (maxW x maxH).
 */
export function fitDimensionsInBox(
  naturalW: number | null | undefined,
  naturalH: number | null | undefined,
  maxW: number,
  maxH: number,
): { width: number; height: number } {
  const validW = typeof naturalW === 'number' && Number.isFinite(naturalW) && naturalW > 0;
  const validH = typeof naturalH === 'number' && Number.isFinite(naturalH) && naturalH > 0;
  const srcW = validW ? naturalW : 240;
  const srcH = validH ? naturalH : 100;
  const scale = Math.min(maxW / srcW, maxH / srcH);
  return {
    width: Math.max(1, srcW * scale),
    height: Math.max(1, srcH * scale),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = src;
  });
}

function renderToCanvasDataUrl(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  mime: 'image/png' | 'image/jpeg',
  quality?: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return quality !== undefined ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
}

/**
 * Normalizes an uploaded PNG, JPG, WebP, or SVG logo file into a compact PNG (or JPEG fallback)
 * base64 data URL with bounded dimensions suitable for localStorage, ExcelJS, and jsPDF.
 */
export async function normalizeLogoFile(
  file: File,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const hasAllowedMime = file.type ? ALLOWED_MIME_SET.has(file.type.toLowerCase()) : false;
  const hasAllowedExt = ALLOWED_EXT_RE.test(file.name);
  if (!hasAllowedMime && !hasAllowedExt) {
    throw new Error('Please choose a PNG, JPG, WebP, or SVG image.');
  }
  if (file.size > MAX_LOGO_UPLOAD_BYTES) {
    throw new Error('Logo file is too large (maximum 10 MB).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const isSvg = file.type.toLowerCase() === 'image/svg+xml' || /\.svg$/i.test(file.name);

  let box: { width: number; height: number };
  if (natW > 0 && natH > 0) {
    if (!isSvg && natW <= 480 && natH <= 180) {
      box = { width: natW, height: natH };
    } else {
      box = fitDimensionsInBox(natW, natH, 480, 180);
    }
  } else {
    box = { width: 360, height: 140 };
  }

  const primaryPng = renderToCanvasDataUrl(img, box.width, box.height, 'image/png');
  if (parseLogoDataUrl(primaryPng)) {
    return {
      dataUrl: primaryPng,
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
  }

  const smallerBox = fitDimensionsInBox(box.width, box.height, 320, 120);
  const smallerPng = renderToCanvasDataUrl(img, smallerBox.width, smallerBox.height, 'image/png');
  if (parseLogoDataUrl(smallerPng)) {
    return {
      dataUrl: smallerPng,
      width: Math.round(smallerBox.width),
      height: Math.round(smallerBox.height),
    };
  }

  const jpegFallback = renderToCanvasDataUrl(
    img,
    smallerBox.width,
    smallerBox.height,
    'image/jpeg',
    0.88,
  );
  if (parseLogoDataUrl(jpegFallback)) {
    return {
      dataUrl: jpegFallback,
      width: Math.round(smallerBox.width),
      height: Math.round(smallerBox.height),
    };
  }

  throw new Error('Logo image exceeds maximum encoded size after compression. Try a simpler image.');
}

export function loadSavedCompanyBranding(): CompanyBranding | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COMPANY_BRANDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const companyName = typeof parsed.companyName === 'string' ? parsed.companyName : '';
    const parsedLogo = parseLogoDataUrl(
      typeof parsed.companyLogoDataUrl === 'string' ? parsed.companyLogoDataUrl : null,
    );
    const hasLogo = parsedLogo !== null;
    const companyLogoWidth =
      hasLogo &&
      typeof parsed.companyLogoWidth === 'number' &&
      Number.isFinite(parsed.companyLogoWidth) &&
      parsed.companyLogoWidth > 0
        ? parsed.companyLogoWidth
        : null;
    const companyLogoHeight =
      hasLogo &&
      typeof parsed.companyLogoHeight === 'number' &&
      Number.isFinite(parsed.companyLogoHeight) &&
      parsed.companyLogoHeight > 0
        ? parsed.companyLogoHeight
        : null;
    return {
      companyName,
      companyLogoDataUrl: parsedLogo?.dataUrl ?? null,
      companyLogoWidth,
      companyLogoHeight,
    };
  } catch {
    return null;
  }
}

export function saveCompanyBranding(branding: CompanyBranding): void {
  if (typeof window === 'undefined') return;
  try {
    const parsedLogo = parseLogoDataUrl(branding.companyLogoDataUrl);
    const payload: CompanyBranding = {
      companyName: branding.companyName,
      companyLogoDataUrl: parsedLogo?.dataUrl ?? null,
      companyLogoWidth: parsedLogo ? branding.companyLogoWidth : null,
      companyLogoHeight: parsedLogo ? branding.companyLogoHeight : null,
    };
    window.localStorage.setItem(COMPANY_BRANDING_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota or restricted-context errors
  }
}
