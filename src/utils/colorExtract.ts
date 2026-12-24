/**
 * Extracts a very soft, low-saturation HSL tint from an album cover image
 * so the UI gently harmonizes with artwork without ever introducing loud accent colors.
 */
export function extractSoftAmbientHsl(
  imageUrl: string | null,
  fallbackHue = 210
): Promise<string> {
  if (!imageUrl || typeof document === 'undefined') {
    return Promise.resolve(`${fallbackHue} 8% 58%`);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(`${fallbackHue} 8% 58%`);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          rSum += data[i];
          gSum += data[i + 1];
          bSum += data[i + 2];
          count++;
        }

        if (count === 0) {
          resolve(`${fallbackHue} 8% 58%`);
          return;
        }

        const r = rSum / count / 255;
        const g = gSum / count / 255;
        const b = bSum / count / 255;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const l = (max + min) / 2;
        let h = fallbackHue;
        let s = 0;

        if (max !== min) {
          const d = max - min;
          s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          switch (max) {
            case r:
              h = (g - b) / d + (g < b ? 6 : 0);
              break;
            case g:
              h = (b - r) / d + 2;
              break;
            default:
              h = (r - g) / d + 4;
              break;
          }
          h *= 60;
        }

        // Clamp saturation low (<= 14%) to preserve the calm soft-UI palette
        const softSat = Math.round(Math.min(14, Math.max(4, s * 45)));
        const softLight = Math.round(Math.min(68, Math.max(36, l * 100)));
        resolve(`${Math.round(h)} ${softSat}% ${softLight}%`);
      } catch {
        resolve(`${fallbackHue} 8% 58%`);
      }
    };
    img.onerror = () => resolve(`${fallbackHue} 8% 58%`);
    img.src = imageUrl;
  });
}
