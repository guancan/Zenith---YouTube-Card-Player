import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, X, Youtube, LayoutGrid, Trash2, Settings, AlertCircle, RefreshCw, Hash, History, ArrowUpNarrowWide, ArrowDownWideNarrow, Calendar, Eye, User, Clock, ListFilter, Check } from 'lucide-react';
import { VideoCard } from './components/VideoCard';
import { parseInputText, VideoData, fetchVideoDetails } from './utils/youtube';

const STORAGE_KEY = 'zenith_video_playlist';
const API_KEY_STORAGE = 'zenith_yt_api_key';
const TOPICS_STORAGE = 'zenith_recent_topics';
const SORT_PREF_STORAGE = 'zenith_sort_pref';

type SortField = 'viewCount' | 'publishedAt' | 'channelTitle' | 'addedAt';
type SortOrder = 'asc' | 'desc';

function App() {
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

  // Load data and key on mount
  useEffect(() => {
    const savedVideos = localStorage.getItem(STORAGE_KEY);
    const savedKey = localStorage.getItem(API_KEY_STORAGE);
    const savedTopics = localStorage.getItem(TOPICS_STORAGE);
    const savedSort = localStorage.getItem(SORT_PREF_STORAGE);
    
    if (savedKey) setApiKey(savedKey);
    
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
  }, []);

  // Save videos
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(videos));
  }, [videos]);

  // Save Sort Pref
  useEffect(() => {
    localStorage.setItem(SORT_PREF_STORAGE, JSON.stringify({ field: sortField, order: sortOrder }));
  }, [sortField, sortOrder]);

  // Save API Key
  const handleSaveKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem(API_KEY_STORAGE, key);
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

    const topic = inputTopic.trim() || 'General';
    const timestamp = Date.now();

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
    
    setInputText('');
    setInputTopic('');
    setInputOpen(false);
  };

  const handleForceRefresh = () => {
    refreshStats(videos, apiKey);
  };

  const handleRemoveVideo = (id: string) => {
    setVideos(prev => prev.filter(v => v.id !== id));
  };

  const clearAll = () => {
    if (window.confirm('Are you sure you want to clear all videos?')) {
      setVideos([]);
    }
  };

  // Group videos by topic and sort within groups
  const groupedVideos = useMemo(() => {
    const groups: Record<string, VideoData[]> = {};
    videos.forEach(video => {
      const t = video.topic || 'General';
      if (!groups[t]) {
        groups[t] = [];
      }
      groups[t].push(video);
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
      case 'viewCount': return 'Views';
      case 'publishedAt': return 'Published';
      case 'channelTitle': return 'Author';
      case 'addedAt': return 'Added';
      default: return 'Sort';
    }
  };

  return (
    <div className="min-h-screen bg-background text-text selection:bg-primary/30">
      
      {/* Header */}
      <header className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 border-b ${isScrolled ? 'bg-background/80 backdrop-blur-md border-white/5 py-3' : 'bg-transparent border-transparent py-6'}`}>
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-orange-600 flex items-center justify-center shadow-lg shadow-primary/20">
              <Youtube className="w-6 h-6 text-white fill-white" />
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
                  title="Sort Videos"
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
                      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3 px-1">Sort By</h4>
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        <button 
                          onClick={() => setSortField('viewCount')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'viewCount' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Eye className="w-3.5 h-3.5" /> Views</span>
                          {sortField === 'viewCount' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('publishedAt')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'publishedAt' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5" /> Date</span>
                          {sortField === 'publishedAt' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('channelTitle')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'channelTitle' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><User className="w-3.5 h-3.5" /> Author</span>
                          {sortField === 'channelTitle' && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <button 
                          onClick={() => setSortField('addedAt')}
                          className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${sortField === 'addedAt' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5 text-white/80'}`}
                        >
                          <span className="flex items-center gap-2"><Clock className="w-3.5 h-3.5" /> Added</span>
                          {sortField === 'addedAt' && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="h-px bg-white/10 mb-4" />

                      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3 px-1">Order</h4>
                      <div className="flex bg-white/5 p-1 rounded-lg">
                        <button 
                          onClick={() => setSortOrder('asc')}
                          className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-md text-xs font-medium transition-all ${sortOrder === 'asc' ? 'bg-white/10 text-white shadow-sm' : 'text-muted hover:text-white'}`}
                        >
                          <ArrowUpNarrowWide className="w-3.5 h-3.5" /> Ascending
                        </button>
                        <button 
                          onClick={() => setSortOrder('desc')}
                          className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-md text-xs font-medium transition-all ${sortOrder === 'desc' ? 'bg-white/10 text-white shadow-sm' : 'text-muted hover:text-white'}`}
                        >
                          <ArrowDownWideNarrow className="w-3.5 h-3.5" /> Descending
                        </button>
                      </div>
                   </div>
                 </>
               )}
             </div>

             <button 
               onClick={() => setSettingsOpen(true)}
               className={`p-2 rounded-lg transition-colors ${!apiKey ? 'text-orange-400 bg-orange-400/10 animate-pulse' : 'text-muted hover:text-white hover:bg-white/5'}`}
               title="Settings"
             >
                <Settings className="w-5 h-5" />
             </button>

             {apiKey && videos.length > 0 && (
               <button 
                 onClick={handleForceRefresh}
                 className={`p-2 rounded-lg text-muted hover:text-white hover:bg-white/5 transition-colors ${isLoadingStats ? 'animate-spin' : ''}`}
                 title="Refresh Stats"
               >
                 <RefreshCw className="w-5 h-5" />
               </button>
             )}

             <span className="hidden sm:block text-sm text-muted font-medium mx-2 border-l border-white/10 pl-4 h-5 leading-5">
                {videos.length} {videos.length === 1 ? 'Video' : 'Videos'}
             </span>

            {videos.length > 0 && (
                <button
                    onClick={clearAll}
                    className="p-2 text-muted hover:text-red-400 transition-colors rounded-lg hover:bg-white/5"
                    title="Clear All"
                >
                    <Trash2 className="w-5 h-5" />
                </button>
            )}
            <button
              onClick={() => setInputOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-white text-black font-semibold rounded-full hover:bg-gray-200 transition-colors shadow-lg shadow-white/5 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Links</span>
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
               <h3 className="text-orange-400 font-medium text-sm">Missing YouTube Data API Key</h3>
               <p className="text-orange-400/70 text-sm mt-1">
                 To see views, likes, and titles for benchmarking, please add your API Key in settings.
               </p>
               <button 
                onClick={() => setSettingsOpen(true)}
                className="mt-2 text-xs font-semibold text-orange-400 hover:text-orange-300 underline"
               >
                 Open Settings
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
            <h2 className="text-2xl font-bold text-white mb-2">Benchmarking Collection</h2>
            <p className="text-muted max-w-md mb-8">
              Paste YouTube links to analyze performance. Compare views, likes, and engagement rates in grouped sessions.
            </p>
            <button
              onClick={() => setInputOpen(true)}
              className="px-6 py-3 bg-primary hover:bg-red-500 text-white font-semibold rounded-lg transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40"
            >
              Start Collecting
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
                    <h2 className="text-2xl font-bold text-white tracking-tight">{topic}</h2>
                    <p className="text-sm text-muted">
                      {groupedVideos[topic].length} {groupedVideos[topic].length === 1 ? 'Video' : 'Videos'} 
                      {groupedVideos[topic][0]?.addedAt ? ` • Last updated ${new Date(groupedVideos[topic][0].addedAt!).toLocaleDateString()}` : ''}
                    </p>
                 </div>
              </div>

              {/* Session Grid */}
              <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 space-y-6">
                {groupedVideos[topic].map((video) => (
                  <div key={video.id} className="break-inside-avoid">
                    <VideoCard video={video} onRemove={handleRemoveVideo} />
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
                <h3 className="text-xl font-bold text-white">Add Videos</h3>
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
                   <Hash className="w-3.5 h-3.5" /> Topic / Session (Optional)
                </label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={inputTopic}
                    onChange={(e) => setInputTopic(e.target.value)}
                    placeholder="e.g., Q1 Competitors, Tech Reviews..."
                    className="w-full bg-black/50 border border-white/10 rounded-xl p-3 pl-4 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
                
                {/* Recent Topics History */}
                {recentTopics.length > 0 && (
                   <div className="flex flex-wrap gap-2 mt-2">
                      <div className="flex items-center gap-1.5 text-xs text-muted mr-1">
                        <History className="w-3 h-3" /> Recent:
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
                   <Youtube className="w-3.5 h-3.5" /> Video Links
                </label>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Paste YouTube links here (one per line)..."
                  className="w-full h-32 bg-black/50 border border-white/10 rounded-xl p-4 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent resize-none font-mono text-sm leading-relaxed"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setInputOpen(false)}
                  className="px-5 py-2.5 text-sm font-medium text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddVideos}
                  disabled={!inputText.trim()}
                  className="px-5 py-2.5 text-sm font-medium bg-white text-black rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-all"
                >
                  Add to Session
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
                <h3 className="text-xl font-bold text-white">Settings</h3>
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
                  <label className="block text-sm font-medium text-white/80 uppercase tracking-wider mb-3">YouTube API Key</label>
                  <input 
                    type="password"
                    value={apiKey}
                    onChange={(e) => handleSaveKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full bg-black/50 border border-white/10 rounded-lg p-3 text-white placeholder:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                  <p className="text-xs text-muted mt-2 leading-relaxed">
                    Required for views & dates. <br/>
                    <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      Get free key (Google Cloud Console)
                    </a>
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-8">
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="px-5 py-2.5 text-sm font-medium bg-white text-black rounded-lg hover:bg-gray-200"
                >
                  Done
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