import React, { useState } from 'react';

interface BlurImageProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export const BlurImage: React.FC<BlurImageProps> = ({
  src,
  alt,
  className = '',
  onClick,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <div
        onClick={onClick}
        className={`bg-gradient-to-br from-slate-800 to-slate-900 ${className}`}
      />
    );
  }

  return (
    <div
      onClick={onClick}
      className={`relative overflow-hidden bg-slate-900 ${className}`}
    >
      {!loaded && (
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 animate-pulse" />
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={`w-full h-full object-cover transition-all duration-700 ease-out ${
          loaded ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-105 blur-md'
        }`}
      />
    </div>
  );
};
