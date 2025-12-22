export interface VideoData {
  id: string;
  originalUrl: string;
  isShort: boolean;
  // Metadata from API
  title?: string;
  channelTitle?: string;
  viewCount?: string;
  likeCount?: string;
  commentCount?: string;
  publishedAt?: string;
  thumbnailUrl?: string;
  // Context Data
  topic?: string;
  addedAt?: number;
}

export const extractVideoId = (url: string): VideoData | null => {
  if (!url) return null;

  // Pattern for Shorts
  const shortsPattern = /youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/;
  const shortsMatch = url.match(shortsPattern);
  if (shortsMatch && shortsMatch[1]) {
    return {
      id: shortsMatch[1],
      originalUrl: url,
      isShort: true
    };
  }

  // Pattern for Standard Videos (watch?v=, youtu.be/, embed/)
  const standardPattern = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = url.match(standardPattern);
  
  if (match && match[1]) {
    return {
      id: match[1],
      originalUrl: url,
      isShort: false
    };
  }

  return null;
};

export const parseInputText = (text: string): VideoData[] => {
  const rawUrls = text.split(/[\n,\s]+/).filter(Boolean);
  const videos: VideoData[] = [];
  const seenIds = new Set<string>();

  rawUrls.forEach(url => {
    const data = extractVideoId(url);
    if (data && !seenIds.has(data.id)) {
      seenIds.add(data.id);
      videos.push(data);
    }
  });

  return videos;
};

// --- New Analytics Utilities ---

export const formatCompactNumber = (numStr?: string | number, locale: 'en' | 'zh' = 'en'): string => {
  if (!numStr) return '-';
  const num = typeof numStr === 'string' ? parseInt(numStr, 10) : numStr;
  
  if (isNaN(num)) return '-';

  const resolvedLocale = locale === 'zh' ? 'zh-CN' : 'en-US';
  return Intl.NumberFormat(resolvedLocale, {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(num);
};

export const formatTimeAgo = (dateString?: string, locale: 'en' | 'zh' = 'en'): string => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  const useZh = locale === 'zh';

  let interval = seconds / 31536000;
  if (interval > 1) return useZh ? `${Math.floor(interval)}年前` : Math.floor(interval) + "y ago";
  
  interval = seconds / 2592000;
  if (interval > 1) return useZh ? `${Math.floor(interval)}个月前` : Math.floor(interval) + "mo ago";
  
  interval = seconds / 86400;
  if (interval > 1) return useZh ? `${Math.floor(interval)}天前` : Math.floor(interval) + "d ago";
  
  interval = seconds / 3600;
  if (interval > 1) return useZh ? `${Math.floor(interval)}小时前` : Math.floor(interval) + "h ago";
  
  interval = seconds / 60;
  if (interval > 1) return useZh ? `${Math.floor(interval)}分钟前` : Math.floor(interval) + "m ago";
  
  return useZh ? "刚刚" : "Just now";
};

export const fetchVideoDetails = async (videoIds: string[], apiKey: string): Promise<Record<string, Partial<VideoData>>> => {
  if (!apiKey || videoIds.length === 0) return {};

  // YouTube API allows max 50 ids per request
  const chunks = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    chunks.push(videoIds.slice(i, i + 50));
  }

  const results: Record<string, Partial<VideoData>> = {};

  try {
    for (const chunk of chunks) {
      const ids = chunk.join(',');
      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${ids}&key=${apiKey}`
      );
      
      if (!response.ok) {
        console.error("YouTube API Error:", await response.text());
        continue;
      }

      const data = await response.json();
      
      if (data.items) {
        data.items.forEach((item: any) => {
          results[item.id] = {
            title: item.snippet.title,
            channelTitle: item.snippet.channelTitle,
            publishedAt: item.snippet.publishedAt,
            viewCount: item.statistics.viewCount,
            likeCount: item.statistics.likeCount,
            commentCount: item.statistics.commentCount,
            thumbnailUrl: item.snippet.thumbnails.maxres?.url || item.snippet.thumbnails.high?.url || item.snippet.thumbnails.medium?.url
          };
        });
      }
    }
  } catch (error) {
    console.error("Failed to fetch video details", error);
  }

  return results;
};
