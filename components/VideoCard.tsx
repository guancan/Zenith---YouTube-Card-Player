import React, { useState, useRef } from 'react';
import { Play, ExternalLink, Trash2, Eye, ThumbsUp, MessageCircle, Calendar } from 'lucide-react';
import { VideoData, formatCompactNumber, formatTimeAgo } from '../utils/youtube';
import { Locale, Translator } from '../utils/i18n';

interface VideoCardProps {
  video: VideoData;
  onRemove: (id: string) => void;
  locale: Locale;
  t: Translator;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, onRemove, locale, t }) => {
  const [isHovering, setIsHovering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Determine aspect ratio based on video type
  const aspectRatioClass = video.isShort ? 'aspect-[9/16]' : 'aspect-video';

  const handleMouseEnter = () => {
    // Small delay to prevent flickering on rapid mouse movements
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovering(true);
      setIsPlaying(true);
    }, 300); // Increased slightly to avoid accidental triggers while scanning
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    setIsHovering(false);
    setIsPlaying(false);
  };

  // Use API thumbnail if available, fallback to calculated one
  const thumbnailQuality = 'hqdefault.jpg';
  const fallbackThumb = `https://img.youtube.com/vi/${video.id}/${thumbnailQuality}`;
  const displayThumb = video.thumbnailUrl || fallbackThumb;

  const handleParseVideo = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const ytUrl = `https://www.youtube.com/watch?v=${video.id}`;
    const parserUrl = `http://localhost:3000/?yt=${encodeURIComponent(ytUrl)}`;
    window.open(parserUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className={`relative group bg-surface rounded-xl overflow-hidden shadow-lg transition-all duration-300 hover:shadow-2xl hover:scale-[1.01] ring-1 ring-white/5 break-inside-avoid mb-6 flex flex-col`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 1. Media Section (Top) */}
      <div className={`w-full ${aspectRatioClass} bg-black relative overflow-hidden shrink-0`}>
        {/* Thumbnail */}
        <div 
          className={`absolute inset-0 bg-cover bg-center transition-opacity duration-500 ${isPlaying ? 'opacity-0' : 'opacity-100'}`}
          style={{ backgroundImage: `url(${displayThumb})` }}
        >
           {/* Gradient for Play Button contrast */}
           <div className="absolute inset-0 bg-black/10" />
        </div>

        {/* Play Icon */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xl group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 text-white fill-white ml-1" />
            </div>
          </div>
        )}

        {/* Iframe Player */}
        {isPlaying && (
          <iframe
            className="absolute inset-0 w-full h-full animate-fade-in"
            src={`https://www.youtube.com/embed/${video.id}?autoplay=1&mute=0&controls=1&modestbranding=1&rel=0&loop=1&playlist=${video.id}`}
            title={t('youtubePlayerTitle')}
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}

        {/* Overlay Actions (Delete) */}
        <div className="absolute top-2 right-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-20">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onRemove(video.id);
            }}
            className="p-1.5 rounded-full bg-black/60 hover:bg-red-500/80 text-white backdrop-blur-sm transition-colors"
            title={t('remove')}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Metadata Section (Bottom) - Always Visible for Analysis */}
      <div className="p-4 flex flex-col gap-3 bg-surface border-t border-white/5">
        
        {/* Title & Channel */}
        <div>
          <h3 className="text-sm font-semibold text-white/90 line-clamp-2 leading-tight mb-1" title={video.title}>
            {video.title || t('loadingTitle')}
          </h3>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted truncate max-w-[70%]">
              {video.channelTitle || t('youtubeId', { id: video.id })}
            </p>
            <a 
              href={video.originalUrl} 
              target="_blank" 
              rel="noreferrer"
              className="text-xs text-muted hover:text-primary transition-colors flex items-center gap-1"
            >
              {t('open')} <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Stats Grid - Key for Benchmarking */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
          <div className="flex items-center gap-1.5 text-xs text-white/80" title={t('views')}>
            <Eye className="w-3.5 h-3.5 text-muted" />
            <span className="font-mono">{formatCompactNumber(video.viewCount, locale)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-white/80" title={t('published')}>
            <Calendar className="w-3.5 h-3.5 text-muted" />
            <span>{formatTimeAgo(video.publishedAt, locale)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400" title={t('likes')}>
            <ThumbsUp className="w-3.5 h-3.5" />
            <span className="font-mono">{formatCompactNumber(video.likeCount, locale)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-blue-400" title={t('comments')}>
            <MessageCircle className="w-3.5 h-3.5" />
            <span className="font-mono">{formatCompactNumber(video.commentCount, locale)}</span>
          </div>
        </div>

      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-4 z-30 flex justify-center opacity-0 translate-y-2 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0">
        <button
          type="button"
          onClick={handleParseVideo}
          className="pointer-events-auto flex items-center justify-center rounded-full border border-sky-300/70 bg-sky-300/30 px-4 py-2 text-xs font-semibold text-white shadow-[0_10px_30px_rgba(14,116,144,0.35)] backdrop-blur-sm transition-colors hover:bg-sky-300/40"
        >
          {t('parseVideo')}
        </button>
      </div>
    </div>
  );
};
