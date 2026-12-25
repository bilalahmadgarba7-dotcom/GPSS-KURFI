import { useState } from 'react';
import { Shield } from 'lucide-react';
import { SCHOOL_ASSETS } from '../lib/constants.ts';

interface SchoolCrestProps {
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
};

export function SchoolCrest({ src, size = 'md', className = '' }: SchoolCrestProps) {
  const [failed, setFailed] = useState(false);
  const logoSrc = src || SCHOOL_ASSETS.crest;

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} rounded-full bg-[#0B2347] border border-[#B88F2D] flex items-center justify-center shrink-0 ${className}`}
        aria-label="GPSS Kurfi Crest"
      >
        <Shield className="w-1/2 h-1/2 text-[#CFA847]" strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <img
      src={logoSrc}
      alt="Government Pilot Secondary School Kurfi Crest"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} rounded-full object-cover bg-white border border-slate-200 shrink-0 ${className}`}
    />
  );
}
