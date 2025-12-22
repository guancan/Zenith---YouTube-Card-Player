import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Plus, X, Youtube, LayoutGrid, Trash2, Settings, AlertCircle, RefreshCw, Hash, History, ArrowUpNarrowWide, ArrowDownWideNarrow, Calendar, Eye, User, Clock, ListFilter, Check, Languages } from 'lucide-react';
import { VideoCard } from './components/VideoCard';
import { extractVideoId, parseInputText, VideoData, fetchVideoDetails } from './utils/youtube';
import { LOCALE_STORAGE, Locale, MessageKey, MESSAGES, formatMessage } from './utils/i18n';

const STORAGE_KEY = 'zenith_video_playlist';
const API_KEY_STORAGE = 'zenith_yt_api_key';
const TOPICS_STORAGE = 'zenith_recent_topics';
const SORT_PREF_STORAGE = 'zenith_sort_pref';
const COLLECTIONS_STORAGE = 'zenith_collections';
const METRICS_STORAGE = 'zenith_video_metrics';
const DEFAULT_TOPIC_KEY = 'General';

type SortField = 'viewCount' | 'publishedAt' | 'channelTitle' | 'addedAt';
type SortOrder = 'asc' | 'desc';

type ClipboardCollectionItem = {
  id?: string;
  url?: string;
  type?: string;
  title?: string;
  channel?: string;
  topic?: string;
  searchQuery?: string;
  analytics?: Record<string, unknown>;
  collectedAt?: string;
  source?: string;
};

type ClipboardCollectionPayload = {
  topic?: string;
  searchQuery?: string;
  collectedAt?: string;
  items?: ClipboardCollectionItem[];
  source?: string;
};

type CollectionRecord = {
  id: string;
  createdAt: string;
  topic: string;
  searchQuery?: string;
  source: string;
  payload: ClipboardCollectionPayload;
};

type MetricsRecord = {
  id: string;
  videoId: string;
  fetchedAt: string;
  source: string;
  payload: Partial<VideoData>;
};

const createLocalId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `local_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const readStorageArray = <T,>(key: string): T[] => {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
};

const writeStorageArray = <T,>(key: string, items: T[]) => {
  localStorage.setItem(key, JSON.stringify(items));
};

const appendStorageArray = <T,>(key: string, items: T[]) => {
  if (items.length === 0) return;
  const existing = readStorageArray<T>(key);
  writeStorageArray(key, [...items, ...existing]);
};

function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    if (typeof window === 'undefined') return 'en';
    const saved = localStorage.getItem(LOCALE_STORAGE) as Locale | null;
    if (saved && saved in MESSAGES) return saved;
    const navigatorLang = navigator.language.toLowerCase();
    return navigatorLang.startsWith('zh') ? 'zh' : 'en';
  });

  const [inputOpen, setInputOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  
  // Input State
  const [inputText, setInputText] = useState('');
  const [inputTopic, setInputTopic] = useState('');
  
  // Data State
  const [apiKey, setApiKey] = useState('');
  const [videos, setVideos] = useState<VideoData[]>([]);
  const [recentTopics, setRecentTopics] = useState<string[]>([]);
  
  // Sort State
  const [sortField, setSortField] = useState<SortField>('addedAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  
  // UI State
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const hasLoadedRef = useRef(false);
  const hasSavedVideosRef = useRef(false);

  const t = useCallback((key: MessageKey, vars?: Record<string, string>) => {
    const template = MESSAGES[locale][key] || MESSAGES.en[key] || key;
    return formatMessage(template, vars);
  }, [locale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    }
    localStorage.setItem(LOCALE_STORAGE, locale);
  }, [locale]);

  // Load data and key on mount
  useEffect(() => {
    const savedVideos = localStorage.getItem(STORAGE_KEY);
    const savedKey = localStorage.getItem(API_KEY_STORAGE);
    const savedTopics = localStorage.getItem(TOPICS_STORAGE);
    const savedSort = localStorage.getItem(SORT_PREF_STORAGE);
    const envKey = (process.env.YTB_DATA_API || '').trim();
    
    if (savedKey) {
      setApiKey(savedKey);
    } else if (envKey) {
      setApiKey(envKey);
    }
    
    if (savedVideos) {
      try {
        setVideos(JSON.parse(savedVideos));
      } catch (e) {
        console.error("Failed to parse saved videos", e);
      }
    }

    if (savedTopics) {
      try {
        setRecentTopics(JSON.parse(savedTopics));
      } catch (e) {
        console.error("Failed to parse saved topics", e);
      }
    }

    if (savedSort) {
      try {
        const { field, order } = JSON.parse(savedSort);
        if (field) setSortField(field);
        if (order) setSortOrder(order);
      } catch (e) {
        console.error("Failed to parse saved sort pref", e);
      }
    }

    hasLoadedRef.current = true;
  }, []);

  // Save videos
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    if (!hasSavedVideosRef.current) {
      hasSavedVideosRef.current = true;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(videos));
  }, [videos]);

  // Save Sort Pref
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    localStorage.setItem(SORT_PREF_STORAGE, JSON.stringify({ field: sortField, order: sortOrder }));
  }, [sortField, sortOrder]);

  // Save API Key
  const handleSaveKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem(API_KEY_STORAGE, key);
  };

  const handleToggleLocale = () => {
    setLocale((prev) => (prev === 'en' ? 'zh' : 'en'));
  };

  const persistCollectionPayload = (payload: ClipboardCollectionPayload, sourceOverride?: string) => {
    const source = sourceOverride || payload.source || 'manual';
    const createdAt = payload.collectedAt || new Date().toISOString();
    const topic = payload.topic || payload.searchQuery || DEFAULT_TOPIC_KEY;

    const record: CollectionRecord = {
      id: createLocalId(),
      createdAt,
      topic,
      searchQuery: payload.searchQuery || '',
      source,
      payload: { ...payload, source }
    };

    try {
      appendStorageArray(COLLECTIONS_STORAGE, [record]);
    } catch (error) {
      console.error('Failed to save collection payload', error);
    }
  };

  const persistMetricsSnapshots = (details: Record<string, Partial<VideoData>>) => {
    const entries = Object.entries(details);
    if (entries.length === 0) return;

    const fetchedAt = new Date().toISOString();
    const records: MetricsRecord[] = entries.map(([videoId, payload]) => ({
      id: createLocalId(),
      videoId,
      fetchedAt,
      source: 'yt_api',
      payload
    }));

    try {
      appendStorageArray(METRICS_STORAGE, records);
    } catch (error) {
      console.error('Failed to save metrics snapshot', error);
    }
  };

  // Scroll effect
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch stats for videos that don't have them
  const refreshStats = useCallback(async (videosToUpdate: VideoData[], key: string) => {
    if (!key || videosToUpdate.length === 0) return;

    setIsLoadingStats(true);
    const ids = videosToUpdate.map(v => v.id);
    const details = await fetchVideoDetails(ids, key);

    setVideos(prev => prev.map(v => {
      if (details[v.id]) {
        return { ...v, ...details[v.id] };
      }
      return v;
    }));
    persistMetricsSnapshots(details);
    setIsLoadingStats(false);
  }, []);

  // Trigger fetch when API key is added or videos added
  useEffect(() => {
    if (apiKey && videos.length > 0) {
      // Find videos missing a title as a proxy for missing metadata
      const missingData = videos.filter(v => !v.title);
      if (missingData.length > 0) {
        refreshStats(missingData, apiKey);
      }
    }
  }, [apiKey, videos, refreshStats]);

  const handleAddVideos = () => {
    const newVideosRaw = parseInputText(inputText);
    if (newVideosRaw.length === 0) return;

    const topic = inputTopic.trim() || DEFAULT_TOPIC_KEY;
    const timestamp = Date.now();
    const collectedAt = new Date().toISOString();

    const newVideos: VideoData[] = newVideosRaw.map(v => ({
      ...v,
      topic: topic,
      addedAt: timestamp
    }));

    // Update Video State
    setVideos(prev => {
      const existingIds = new Set(prev.map(v => v.id));
      const filteredNew = newVideos.filter(v => !existingIds.has(v.id));
      return [...filteredNew, ...prev];
    });

    // Update Recent Topics
    if (inputTopic.trim()) {
      setRecentTopics(prev => {
        const unique = new Set([inputTopic.trim(), ...prev]);
        const updated = Array.from(unique).slice(0, 10); // Keep top 10
        localStorage.setItem(TOPICS_STORAGE, JSON.stringify(updated));
        return updated;
      });
    }

    const manualPayload: ClipboardCollectionPayload = {
      topic,
      searchQuery: '',
      collectedAt,
      source: 'manual',
      items: newVideos.map((video) => ({
        id: video.id,
        url: video.originalUrl,
        type: video.isShort ? 'short' : 'video',
        title: video.title,
        channel: video.channelTitle,
        topic,
        searchQuery: '',
        analytics: {},
        collectedAt,
        source: 'manual'
      }))
    };

    persistCollectionPayload(manualPayload, 'manual');
    
    setInputText('');
    setInputTopic('');
    setInputOpen(false);
  };

  const buildUrlFromItem = (item: ClipboardCollectionItem) => {
    if (item.url && item.url.trim()) return item.url.trim();
    if (item.id && item.id.trim()) {
      if (item.type === 'short') {
        return `https://www.youtube.com/shorts/${item.id.trim()}`;
      }
      return `https://www.youtube.com/watch?v=${item.id.trim()}`;
    }
    return '';
  };

  const importCollectionPayload = (payload: ClipboardCollectionPayload) => {
    if (!payload.items || payload.items.length === 0) return 0;

    const now = Date.now();
    const parsedVideos: VideoData[] = [];

    payload.items.forEach((item) => {
      const url = buildUrlFromItem(item);
      const parsed = extractVideoId(url);
      if (!parsed) return;

      const topic = item.topic || payload.topic || payload.searchQuery || DEFAULT_TOPIC_KEY;
      const parsedTime = item.collectedAt ? Date.parse(item.collectedAt) : NaN;

      parsedVideos.push({
        ...parsed,
        title: item.title || parsed.title,
        channelTitle: item.channel || parsed.channelTitle,
        topic,
        addedAt: Number.isFinite(parsedTime) ? parsedTime : now
      });
    });

    if (parsedVideos.length === 0) return 0;

    setVideos((prev) => {
      const existingIds = new Set(prev.map((v) => v.id));
      const filteredNew = parsedVideos.filter((v) => !existingIds.has(v.id));
      return [...filteredNew, ...prev];
    });

    persistCollectionPayload(payload);

    const topicsToAdd = parsedVideos
      .map((video) => video.topic)
      .filter((topic): topic is string => Boolean(topic && topic.trim()));

    if (topicsToAdd.length > 0) {
      setRecentTopics((prev) => {
        const unique = new Set([...topicsToAdd, ...prev]);
        const updated = Array.from(unique).slice(0, 10);
        localStorage.setItem(TOPICS_STORAGE, JSON.stringify(updated));
        return updated;
      });
    }

    setInputText('');
    setInputTopic('');
    setInputOpen(false);

    return parsedVideos.length;
  };

  const tryParseCollectionJson = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
    try {
      const parsed = JSON.parse(trimmed) as ClipboardCollectionPayload;
      if (!parsed || typeof parsed !== 'object') return null;
      if (!Array.isArray(parsed.items)) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  };

  const tryImportFromClipboard = useCallback(async () => {
    if (!navigator.clipboard || !navigator.clipboard.readText) return false;
    try {
      const text = await navigator.clipboard.readText();
      const payload = tryParseCollectionJson(text);
      if (!payload) return false;
      return importCollectionPayload(payload) > 0;
    } catch (error) {
      return false;
    }
  }, []);

  const handleOpenInput = async () => {
    const imported = await tryImportFromClipboard();
    if (!imported) {
      setInputOpen(true);
    }
  };

  const handleForceRefresh = () => {
    refreshStats(videos, apiKey);
  };

  const handleRemoveVideo = (id: string) => {
    setVideos(prev => prev.filter(v => v.id !== id));
  };

  const clearAll = () => {
    if (window.confirm(t('confirmClearAll'))) {
      setVideos([]);
    }
  };

  // Group videos by topic and sort within groups
  const groupedVideos = useMemo(() => {
    const groups: Record<string, VideoData[]> = {};
    videos.forEach(video => {
      const groupKey = video.topic || DEFAULT_TOPIC_KEY;
      if (!groups[groupKey]) {
        groups[groupKey] = [];
      }
      groups[groupKey].push(video);
    });

    // Apply sorting to each group
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => {
        let comparison = 0;
        
        switch (sortField) {
          case 'viewCount':
            const va = parseInt(a.viewCount || '0', 10);
            const vb = parseInt(b.viewCount || '0', 10);
            comparison = va - vb;
            break;
          case 'publishedAt':
            const da = new Date(a.publishedAt || 0).getTime();
            const db = new Date(b.publishedAt || 0).getTime();
            comparison = da - db;
            break;
          case 'channelTitle':
            const ca = a.channelTitle || '';
            const cb = b.channelTitle || '';
            comparison = ca.localeCompare(cb);
            break;
          case 'addedAt':
          default:
            comparison = (a.addedAt || 0) - (b.addedAt || 0);
            break;
        }

        return sortOrder === 'asc' ? comparison : -comparison;
      });
    });

    return groups;
  }, [videos, sortField, sortOrder]);

  // Sort sessions (topics) by most recently added video within them (always kept "fresh" first)
  const sortedTopics = useMemo(() => {
    return Object.keys(groupedVideos).sort((a, b) => {
      const maxA = Math.max(...groupedVideos[a].map(v => v.addedAt || 0));
      const maxB = Math.max(...groupedVideos[b].map(v => v.addedAt || 0));
      return maxB - maxA;
    });
  }, [groupedVideos]);

  const getSortLabel = () => {
    switch(sortField) {
      case 'viewCount': return t('sortLabelViews');
      case 'publishedAt': return t('sortLabelPublished');
      case 'channelTitle': return t('sortLabelAuthor');
      case 'addedAt': return t('sortLabelAdded');
      default: return t('sortLabelDefault');
    }
  };

  const getVideoCountLabel = (count: number) => {
    if (locale === 'zh') return t('videoSingular');
    return count === 1 ? t('videoSingular') : t('videoPlural');
  };

  return (
    <div className="min-h-screen bg-background text-text selection:bg-primary/30">
      
      {/* Header */}
      <header className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 border-b ${isScrolled ? 'bg-background/80 backdrop-blur-md border-white/5 py-3' : 'bg-transparent border-transparent py-6'}`}>
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 flex items-center justify-center">
              <img
                src="/assets/logo/logo-128.png"
                alt="Zenith logo"
                className="w-10 h-10"
                loading="eager"
              />
            </div>
            <h1 className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
              Zenith
            </h1>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
             
             {/* Sort Dropdown */}
             <div className="relative">
               <button 
                  onClick={() => setSortMenuOpen(!sortMenuOpen)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors border border-transparent ${sortMenuOpen ? 'bg-surface border-white/10 text-white' : 'text-muted hover:text-white hover:bg-white/5'}`}
                  title={t('sortVideosTitle')}
               >
                  <ListFilter className="w-5 h-5" />
                  <span className="text-sm font-medium">{getSortLabel()}</span>
                  {sortOrder === 'asc' ? <ArrowUpNarrowWide className="w-3.5 h-3.5 opacity-50" /> : <ArrowDownWideNarrow className="w-3.5 h-3.5 opacity-50" />}
               </button>

               {/* Dropdown Menu */}
               {sortMenuOpen && (
                 <>
                   <div className="fixed inset-0 z-30" onClick={() => setSortMenuOpen(false)}></div>
                   <div className="absolute top-full right-0 mt-2 w-72 bg-[#121212] border border-white/10 rounded-xl shadow-2xl p-4 z-40 animate-fade-in origin-top-right ring-1 ring-black/50">
                      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3 px-1">{t('sortBy')}</h4>
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        <button 
                          onClick={() => setSortField('viewCount')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'viewCount' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Eye className="w-3.5 h-3.5" /> {t('views')}</span>
                          {sortField === 'viewCount' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('publishedAt')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'publishedAt' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5" /> {t('date')}</span>
                          {sortField === 'publishedAt' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('channelTitle')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'channelTitle' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><User className="w-3.5 h-3.5" /> {t('author')}</span>
                          {sortField === 'channelTitle' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('addedAt')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'addedAt' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Clock className="w-3.5 h-3.5" /> {t('added')}</span>
                          {sortField === 'addedAt' && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="h-px bg-white/10 mb-4" />

                      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3 px-1">{t('order')}</h4>
                      <div className="flex bg-white/5 p-1 rounded-lg">
                        <button 
                          onClick={() => setSortOrder('asc')}
                          className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-md text-xs font-medium transition-all ${sortOrder === 'asc' ? 'bg-white/10 text-white shadow-sm' : 'text-muted hover:text-white'}`}
                        >
                          <ArrowUpNarrowWide className="w-3.5 h-3.5" /> {t('ascending')}
                        </button>
                        <button 
                          onClick={() => setSortOrder('desc')}
                          className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-md text-xs font-medium transition-all ${sortOrder === 'desc' ? 'bg-white/10 text-white shadow-sm' : 'text-muted hover:text-white'}`}
                        >
                          <ArrowDownWideNarrow className="w-3.5 h-3.5" /> {t('descending')}
                        </button>
                      </div>
                   </div>
                 </>
               )}
             </div>

             <button 
               onClick={() => setSettingsOpen(true)}
               className={`p-2 rounded-lg transition-colors ${!apiKey ? 'text-orange-400 bg-orange-400/10 animate-pulse' : 'text-muted hover:text-white hover:bg-white/5'}`}
               title={t('settings')}
             >
                <Settings className="w-5 h-5" />
             </button>

             {apiKey && videos.length > 0 && (
               <button 
                 onClick={handleForceRefresh}
                 className={`p-2 rounded-lg text-muted hover:text-white hover:bg-white/5 transition-colors ${isLoadingStats ? 'animate-spin' : ''}`}
                 title={t('refreshStats')}
               >
                 <RefreshCw className="w-5 h-5" />
               </button>
             )}

             <span className="hidden sm:block text-sm text-muted font-medium mx-2 border-l border-white/10 pl-4 h-5 leading-5">
                {videos.length} {getVideoCountLabel(videos.length)}
             </span>

            {videos.length > 0 && (
                <button
                    onClick={clearAll}
                    className="p-2 text-muted hover:text-red-400 transition-colors rounded-lg hover:bg-white/5"
                    title={t('clearAll')}
                >
                    <Trash2 className="w-5 h-5" />
                </button>
            )}
            <button
              onClick={handleToggleLocale}
              className="flex items-center gap-1 px-2 py-2 rounded-lg text-muted hover:text-white hover:bg-white/5 transition-colors"
              title={t('languageToggle')}
              aria-label={t('languageToggle')}
            >
              <Languages className="w-5 h-5" />
              <span className="text-xs font-semibold">{locale === 'en' ? '中文' : 'EN'}</span>
            </button>
            <button
              onClick={handleOpenInput}
              className="flex items-center gap-2 px-4 py-2 bg-white text-black font-semibold rounded-full hover:bg-gray-200 transition-colors shadow-lg shadow-white/5 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t('addLinks')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto min-h-[calc(100vh-100px)]">
        
        {/* Banner if no API Key */}
        {!apiKey && videos.length > 0 && (
           <div className="mb-8 p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl flex items-start gap-3">
             <AlertCircle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
             <div>
              <h3 className="text-orange-400 font-medium text-sm">{t('missingApiKeyTitle')}</h3>
              <p className="text-orange-400/70 text-sm mt-1">
                {t('missingApiKeyBody')}
              </p>
              <button 
                onClick={() => setSettingsOpen(true)}
                className="mt-2 text-xs font-semibold text-orange-400 hover:text-orange-300 underline"
              >
                {t('openSettings')}
              </button>
             </div>
           </div>
        )}

        {/* Empty State */}
        {videos.length === 0 && (
          <div className="flex flex-col items-center justify-center h-[50vh] text-center animate-fade-in">
            <div className="w-20 h-20 bg-surface rounded-full flex items-center justify-center mb-6 border border-white/5">
              <LayoutGrid className="w-10 h-10 text-muted" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{t('emptyTitle')}</h2>
            <p className="text-muted max-w-md mb-8">
              {t('emptyBody')}
            </p>
            <button
              onClick={handleOpenInput}
              className="px-6 py-3 bg-primary hover:bg-red-500 text-white font-semibold rounded-lg transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40"
            >
              {t('startCollecting')}
            </button>
          </div>
        )}

        {/* Content Sessions */}
        <div className="space-y-16">
          {sortedTopics.map(topic => (
            <section key={topic} className="animate-slide-up">
              {/* Session Header */}
              <div className="flex items-center gap-4 mb-6 pb-4 border-b border-white/10">
                 <div className="bg-white/5 p-2 rounded-lg">
                    <Hash className="w-5 h-5 text-primary" />
                 </div>
                 <div>
                    <h2 className="text-2xl font-bold text-white tracking-tight">
                      {topic === DEFAULT_TOPIC_KEY ? t('generalTopic') : topic}
                    </h2>
                    <p className="text-sm text-muted">
                      {groupedVideos[topic].length} {getVideoCountLabel(groupedVideos[topic].length)}
                      {groupedVideos[topic][0]?.addedAt ? ` • ${t('lastUpdated', { date: new Date(groupedVideos[topic][0].addedAt!).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US') })}` : ''}
                    </p>
                 </div>
              </div>

              {/* Session Grid */}
              <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 space-y-6">
                {groupedVideos[topic].map((video) => (
                  <div key={video.id} className="break-inside-avoid">
                    <VideoCard video={video} onRemove={handleRemoveVideo} locale={locale} t={t} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>

      {/* Input Modal */}
      {inputOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div 
            className="w-full max-w-2xl bg-[#121212] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 overflow-y-auto custom-scrollbar">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-white">{t('addVideos')}</h3>
                <button 
                  onClick={() => setInputOpen(false)}
                  className="p-2 text-muted hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Topic Input */}
              <div className="mb-6 space-y-3">
                <label className="text-sm font-medium text-muted flex items-center gap-2">
                   <Hash className="w-3.5 h-3.5" /> {t('topicOptional')}
                </label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={inputTopic}
                    onChange={(e) => setInputTopic(e.target.value)}
                    placeholder={t('topicPlaceholder')}
                    className="w-full bg-black/50 border border-white/10 rounded-xl p-3 pl-4 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
                
                {/* Recent Topics History */}
                {recentTopics.length > 0 && (
                   <div className="flex flex-wrap gap-2 mt-2">
                      <div className="flex items-center gap-1.5 text-xs text-muted mr-1">
                        <History className="w-3 h-3" /> {t('recent')}
                      </div>
                      {recentTopics.map(topic => (
                        <button
                          key={topic}
                          onClick={() => setInputTopic(topic)}
                          className="px-2.5 py-1 text-xs rounded-full bg-white/5 hover:bg-white/10 text-gray-300 border border-white/5 transition-colors"
                        >
                          {topic}
                        </button>
                      ))}
                   </div>
                )}
              </div>
              
              <div className="relative">
                <label className="text-sm font-medium text-muted flex items-center gap-2 mb-2">
                   <Youtube className="w-3.5 h-3.5" /> {t('videoLinks')}
                </label>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={t('pasteLinks')}
                  className="w-full h-32 bg-black/50 border border-white/10 rounded-xl p-4 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent resize-none font-mono text-sm leading-relaxed"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setInputOpen(false)}
                  className="px-5 py-2.5 text-sm font-medium text-gray-400 hover:text-white transition-colors"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={handleAddVideos}
                  disabled={!inputText.trim()}
                  className="px-5 py-2.5 text-sm font-medium bg-white text-black rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-all"
                >
                  {t('addToSession')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal - API Key Only */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div 
            className="w-full max-w-lg bg-[#121212] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-white">{t('settings')}</h3>
                <button 
                  onClick={() => setSettingsOpen(false)}
                  className="p-2 text-muted hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-6">
                {/* API Key Section */}
                <div>
                  <label className="block text-sm font-medium text-white/80 uppercase tracking-wider mb-3">{t('youtubeApiKeyLabel')}</label>
                  <input 
                    type="password"
                    value={apiKey}
                    onChange={(e) => handleSaveKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg p-3 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                  <p className="text-xs text-muted mt-2 leading-relaxed">
                    {t('apiKeyHelp')} <br/>
                    <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      {t('getFreeKey')}
                    </a>
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-8">
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="px-5 py-2.5 text-sm font-medium bg-white text-black rounded-lg hover:bg-gray-200"
                >
                  {t('done')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
