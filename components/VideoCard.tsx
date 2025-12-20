import React, { useState, useRef } from 'react';
import { Play, ExternalLink, Trash2, Eye, ThumbsUp, MessageCircle, Calendar } from 'lucide-react';
import { VideoData, formatCompactNumber, formatTimeAgo } from '../utils/youtube';

interface VideoCardProps {
  video: VideoData;
  onRemove: (id: string) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, onRemove }) => {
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
            title="YouTube video player"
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
            title="Remove"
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
            {video.title || 'Loading title...'}
          </h3>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted truncate max-w-[70%]">
              {video.channelTitle || 'YouTube ID: ' + video.id}
            </p>
            <a 
              href={video.originalUrl} 
              target="_blank" 
              rel="noreferrer"
              className="text-xs text-muted hover:text-primary transition-colors flex items-center gap-1"
            >
              Open <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Stats Grid - Key for Benchmarking */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
          <div className="flex items-center gap-1.5 text-xs text-white/80" title="Views">
            <Eye className="w-3.5 h-3.5 text-muted" />
            <span className="font-mono">{formatCompactNumber(video.viewCount)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-white/80" title="Published">
            <Calendar className="w-3.5 h-3.5 text-muted" />
            <span>{formatTimeAgo(video.publishedAt)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-400" title="Likes">
            <ThumbsUp className="w-3.5 h-3.5" />
            <span className="font-mono">{formatCompactNumber(video.likeCount)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-blue-400" title="Comments">
            <MessageCircle className="w-3.5 h-3.5" />
            <span className="font-mono">{formatCompactNumber(video.commentCount)}</span>
          </div>
        </div>

      </div>
    </div>
  );
};