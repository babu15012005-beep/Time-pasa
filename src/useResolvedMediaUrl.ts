import { useEffect, useState } from 'react';
import { getVideoBlob } from '../services/mediaDb';

export function useResolvedMediaUrl(mediaUrl: string, mediaDbKey?: string): string {
  const [resolvedUrl, setResolvedUrl] = useState<string>(() =>
    mediaDbKey ? '' : mediaUrl
  );

  useEffect(() => {
    if (!mediaDbKey) {
      setResolvedUrl(mediaUrl);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    getVideoBlob(mediaDbKey).then((blob) => {
      if (!active) return;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        setResolvedUrl(objectUrl);
      } else {
        setResolvedUrl(mediaUrl);
      }
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaUrl, mediaDbKey]);

  return resolvedUrl;
}
