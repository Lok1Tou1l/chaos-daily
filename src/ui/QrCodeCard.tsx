import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode } from 'lucide-react';

interface QrCodeCardProps {
  url: string;
  code: string | null;
  size?: number;
}

export function QrCodeCard({ url, code, size = 128 }: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!code) {
      setDataUrl(null);
      return;
    }

    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#171326',
        light: '#fff8eb',
      },
      errorCorrectionLevel: 'M',
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [url, code, size]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe contexts
    }
  };

  return (
    <div className="flex items-center gap-3.5">
      <div
        className="game-ticket flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#fff8eb] p-1.5"
        style={{ width: size, height: size }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={code ? `QR code to join room ${code} on your phone` : 'Room QR code'}
            referrerPolicy="no-referrer"
            className="h-full w-full rounded-xl object-contain"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 text-[#171326]/60">
            <QrCode className="h-7 w-7" />
            <span className="text-[10px] font-extrabold">Creating...</span>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-extrabold tracking-wider text-[#fbbf24] uppercase">
          Scan QR on Phone
        </div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-xs font-bold text-slate-300">Room Code:</span>
          <span className="font-display text-2xl font-bold tracking-[0.2em] text-white tabular-nums">
            {code ?? '----'}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug font-semibold text-slate-300">
          Point any phone camera at the QR code to turn your phone into a live wireless controller.
        </p>
        {code && (
          <button
            type="button"
            onClick={handleCopy}
            className="game-btn mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#fff8eb] px-2.5 py-1 text-[11px] font-extrabold text-[#171326] hover:bg-[#fde68a]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                <span>Link Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy Phone Link</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
