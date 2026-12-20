import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@appdeploy/client';
import {
  AudioLines,
  Disc3,
  Download,
  FolderUp,
  Heart,
  ListMusic,
  Music2,
  Smartphone,
  Search,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
  Plus,
  Clock3,
  Maximize2,
  Minimize2,
  Trash2,
} from 'lucide-react';

const DB_NAME = 'vyora-library';
const DB_VERSION = 1;
const TRACK_STORE = 'tracks';

type Track = { id: string; name: string; fileName: string; url: string; artist?: string; album?: string; year?: string; genre?: string };
type AudioTags = { title?: string; artist?: string; album?: string; year?: string; genre?: string };

const decodeTagText = (bytes: Uint8Array) => {
  if (!bytes.length) return '';
  const encoding = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (encoding === 1) return new TextDecoder('utf-16').decode(payload).replace(/\0+$/g, '').trim();
    if (encoding === 2) return new TextDecoder('utf-16be').decode(payload).replace(/\0+$/g, '').trim();
    if (encoding === 3) return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
    return new TextDecoder('windows-1252').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return new TextDecoder().decode(payload).replace(/\0+$/g, '').trim();
  }
};

const readAudioTags = async (file: File): Promise<AudioTags> => {
  const fallback = file.name.replace(/\.[^.]+$/, '');
  const split = fallback.split(/\s+-\s+/);
  const tags: AudioTags = split.length > 1
    ? { artist: split[0].trim(), title: split.slice(1).join(' - ').trim() }
    : { title: fallback };
  if (!/\.mp3$/i.test(file.name) || file.size < 10) return tags;
  try {
    const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 3)) !== 'ID3') return tags;
    const version = bytes[3];
    if (version !== 3 && version !== 4) return tags;
    const tagSize = ((bytes[6] & 127) << 21) | ((bytes[7] & 127) << 14) | ((bytes[8] & 127) << 7) | (bytes[9] & 127);
    const end = Math.min(10 + tagSize, bytes.length);
    let offset = 10;
    const fields: Record<string, keyof AudioTags> = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TDRC: 'year', TYER: 'year', TCON: 'genre' };
    while (offset + 10 <= end) {
      const frameId = String.fromCharCode(...bytes.slice(offset, offset + 4));
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const size = version === 4
        ? ((bytes[offset + 4] & 127) << 21) | ((bytes[offset + 5] & 127) << 14) | ((bytes[offset + 6] & 127) << 7) | (bytes[offset + 7] & 127)
        : (bytes[offset + 4] * 0x1000000) + (bytes[offset + 5] << 16) + (bytes[offset + 6] << 8) + bytes[offset + 7];
      if (!size || offset + 10 + size > end) break;
      const key = fields[frameId];
      if (key) {
        const value = decodeTagText(bytes.slice(offset + 10, offset + 10 + size));
        if (value) tags[key] = value.split('\0')[0];
      }
      offset += 10 + size;
    }
  } catch {
    // A damaged or unsupported tag falls back to the filename.
  }
  return tags;
};
type DownloadedIds = string[];
type Playlist = { id: string; name: string; trackIds: string[] };
type HistoryItem = { id: string; title: string; kind: 'local' | 'youtube'; detail: string; playedAt: number };

const formatTime = (value: number) => {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60).toString().padStart(2, '0');
  return minutes + ':' + seconds;
};

const openLibraryDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TRACK_STORE)) {
        db.createObjectStore(TRACK_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const saveTrackFile = async (track: { id: string; name: string; fileName: string; file: File; artist?: string; album?: string; year?: string; genre?: string }) => {
  const db = await openLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(TRACK_STORE, 'readwrite');
    transaction.objectStore(TRACK_STORE).put({
      id: track.id,
      name: track.name,
      fileName: track.fileName,
      artist: track.artist,
      album: track.album,
      year: track.year,
      genre: track.genre,
      blob: track.file,
    });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  db.close();
};

const loadSavedTracks = async (): Promise<Track[]> => {
  const db = await openLibraryDb();
  const records = await new Promise<Array<{ id: string; name: string; fileName: string; artist?: string; album?: string; year?: string; genre?: string; blob: Blob }>>((resolve, reject) => {
    const request = db.transaction(TRACK_STORE, 'readonly').objectStore(TRACK_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return records.map(record => ({
    id: record.id,
    name: record.name,
    fileName: record.fileName,
    artist: record.artist,
    album: record.album,
    year: record.year,
    genre: record.genre,
    url: URL.createObjectURL(record.blob),
  }));
};

const deleteSavedTrack = async (id: string) => {
  const db = await openLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(TRACK_STORE, 'readwrite');
    transaction.objectStore(TRACK_STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
};

const readStoredJson = <T,>(key: string, fallback: T): T => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
};

function App() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [liked, setLiked] = useState<string[]>(() => readStoredJson('vyora-liked', []));
  const [playlists, setPlaylists] = useState<Playlist[]>(() => readStoredJson('vyora-playlists', []));
  const [history, setHistory] = useState<HistoryItem[]>(() => readStoredJson('vyora-history', []));
  const [selectedView, setSelectedView] = useState('all');
  const [downloadedIds, setDownloadedIds] = useState<DownloadedIds>(() => readStoredJson('vyora-downloaded-ids', []));
  const [expandedPlayer, setExpandedPlayer] = useState(false);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryMessage, setLibraryMessage] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [youtubeQuery, setYoutubeQuery] = useState('');
  const [youtubeResults, setYoutubeResults] = useState<Array<{ id: string; title: string; channel: string; thumbnail: string }>>([]);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [youtubeError, setYoutubeError] = useState('');
  const [youtubeActive, setYoutubeActive] = useState<{ id: string; title: string; channel: string } | null>(null);
  const [directDownloadUrl, setDirectDownloadUrl] = useState('');
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadMessage, setDownloadMessage] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shouldPlayRef = useRef(false);
  const tracksRef = useRef<Track[]>([]);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const activeTrack = useMemo(
    () => tracks.find(track => track.id === activeId) || null,
    [tracks, activeId]
  );
  const visibleTracks = useMemo(() => {
    if (selectedView === 'phone') return tracks.filter(track => !downloadedIds.includes(track.id));
    if (selectedView === 'downloads') return tracks.filter(track => downloadedIds.includes(track.id));
    if (selectedView === 'favorites') return tracks.filter(track => liked.includes(track.id));
    if (selectedView.startsWith('playlist:')) {
      const playlist = playlists.find(item => item.id === selectedView.slice(9));
      return tracks.filter(track => playlist?.trackIds.includes(track.id));
    }
    return tracks;
  }, [tracks, liked, playlists, selectedView, downloadedIds]);
  const searchedTracks = useMemo(() => {
    const query = libraryQuery.trim().toLocaleLowerCase();
    const filtered = query ? visibleTracks.filter(track => [track.name, track.artist, track.album, track.fileName, track.genre].some(value => value?.toLocaleLowerCase().includes(query))) : visibleTracks;
    return [...filtered].sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'ar') || a.name.localeCompare(b.name, 'ar'));
  }, [visibleTracks, libraryQuery]);

  useEffect(() => {
    let mounted = true;
    loadSavedTracks()
      .then(saved => {
        if (mounted) setTracks(saved);
      })
      .catch(() => {
        if (mounted) setLibraryMessage('تعذر استعادة المكتبة المحفوظة. قد يكون تخزين المتصفح غير متاح.');
      })
      .finally(() => {
        if (mounted) setLibraryLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    localStorage.setItem('vyora-liked', JSON.stringify(liked));
  }, [liked]);

  useEffect(() => {
    localStorage.setItem('vyora-playlists', JSON.stringify(playlists));
  }, [playlists]);

  useEffect(() => {
    localStorage.setItem('vyora-history', JSON.stringify(history.slice(0, 40)));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('vyora-downloaded-ids', JSON.stringify(downloadedIds));
  }, [downloadedIds]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!activeTrack) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setCurrent(0);
      setDuration(0);
      return;
    }
    audio.src = activeTrack.url;
    audio.load();
    setCurrent(0);
    setDuration(0);
    if (shouldPlayRef.current) {
      shouldPlayRef.current = false;
      audio.play().catch(() => setPlaying(false));
    }
  }, [activeId, activeTrack]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  useEffect(() => () => {
    tracksRef.current.forEach(track => URL.revokeObjectURL(track.url));
  }, []);

  const addHistory = (item: Omit<HistoryItem, 'playedAt'>) => {
    setHistory(old => [{ ...item, playedAt: Date.now() }, ...old.filter(entry => !(entry.id === item.id && entry.kind === item.kind))].slice(0, 40));
  };

  const addFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).filter(
      file => file.type.startsWith('audio/') || file.type === 'video/mp4' || /\.(mp3|mp4|wav|m4a|aac|ogg|flac|opus)$/i.test(file.name)
    );
    if (!files.length) return;
    const added: Track[] = await Promise.all(files.map(async file => {
      const tags = await readAudioTags(file);
      return {
        id: crypto.randomUUID(),
        name: tags.title || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        artist: tags.artist,
        album: tags.album,
        year: tags.year,
        genre: tags.genre,
        url: URL.createObjectURL(file),
      };
    }));
    try {
      await Promise.all(files.map((file, index) => saveTrackFile({
        id: added[index].id,
        name: added[index].name,
        fileName: file.name,
        artist: added[index].artist,
        album: added[index].album,
        year: added[index].year,
        genre: added[index].genre,
        file,
      })));
      setLibraryMessage('تم حفظ الملفات على هذا الجهاز.');
    } catch {
      setLibraryMessage('تمت إضافة الملفات للجلسة الحالية، لكن تعذر حفظها بعد إغلاق المتصفح. تحقق من مساحة التخزين.');
    }
    setTracks(old => [...old, ...added]);
    if (!activeId) {
      setActiveId(added[0].id);
      setPlaying(false);
    }
    event.target.value = '';
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!activeTrack) {
      inputRef.current?.click();
      return;
    }
    if (playing) {
      audio?.pause();
      setPlaying(false);
    } else if (audio) {
      try {
        await audio.play();
        setPlaying(true);
        addHistory({ id: activeTrack.id, title: activeTrack.name, kind: 'local', detail: 'من مكتبتك' });
      } catch {
        setPlaying(false);
      }
    }
  };

  const selectTrack = (id: string) => {
    const track = tracks.find(item => item.id === id);
    if (!track) return;
    addHistory({ id: track.id, title: track.name, kind: 'local', detail: 'من مكتبتك' });
    if (id === activeId) {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }
      return;
    }
    shouldPlayRef.current = true;
    setActiveId(id);
    setPlaying(true);
  };

  const moveTrack = (direction: number) => {
    if (!tracks.length) return;
    const index = tracks.findIndex(track => track.id === activeId);
    const next = (index + direction + tracks.length) % tracks.length;
    selectTrack(tracks[next].id);
  };

  // Publish the active local track to Android's system media controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    if (activeTrack && 'MediaMetadata' in window) {
      session.metadata = new MediaMetadata({
        title: activeTrack.name,
        artist: 'VYORA',
        album: 'مكتبتك الموسيقية',
      });
    } else {
      session.metadata = null;
    }
    session.playbackState = playing ? 'playing' : 'paused';

    if (duration > 0 && Number.isFinite(duration)) {
      try {
        session.setPositionState({
          duration,
          playbackRate: audioRef.current?.playbackRate || 1,
          position: Math.min(current, duration),
        });
      } catch {
        // Position state is optional and unsupported by some browsers.
      }
    }
  }, [activeTrack, playing, current, duration]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const play = () => {
      const audio = audioRef.current;
      if (!audio || !activeTrack) return;
      audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    };
    const pause = () => {
      audioRef.current?.pause();
      setPlaying(false);
    };
    const previous = () => moveTrack(-1);
    const next = () => moveTrack(1);
    const seekTo = (event: MediaSessionActionDetails) => {
      if (audioRef.current && typeof event.seekTime === 'number') {
        audioRef.current.currentTime = event.seekTime;
        setCurrent(event.seekTime);
      }
    };
    const seekBy = (offset: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const target = Math.max(0, Math.min(duration || audio.duration || 0, audio.currentTime + offset));
      audio.currentTime = target;
      setCurrent(target);
    };

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', play],
      ['pause', pause],
      ['previoustrack', previous],
      ['nexttrack', next],
      ['seekto', seekTo],
      ['seekbackward', (event) => seekBy(-(event.seekOffset || 10))],
      ['seekforward', (event) => seekBy(event.seekOffset || 10)],
    ];
    handlers.forEach(([action, handler]) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Ignore media actions not supported by this browser.
      }
    });
    return () => {
      handlers.forEach(([action]) => {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Ignore unsupported media actions.
        }
      });
    };
  }, [activeTrack, activeId, tracks, duration]);

  const searchYoutube = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = youtubeQuery.trim();
    if (query.length < 2) {
      setYoutubeError('اكتب اسم أغنية أو فنان (حرفين على الأقل).');
      setYoutubeResults([]);
      return;
    }
    setYoutubeLoading(true);
    setYoutubeError('');
    setYoutubeActive(null);
    try {
      const response = await api.get('/api/youtube/search', { params: { q: query } });
      const items = response.data?.items;
      if (!Array.isArray(items)) throw new Error('تعذر قراءة نتائج البحث.');
      setYoutubeResults(items);
      if (items.length === 0) setYoutubeError('لم نجد نتائج. جرّب كتابة اسم مختلف.');
    } catch (error) {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setYoutubeError(message || 'حصلت مشكلة أثناء البحث. حاول مرة أخرى.');
      setYoutubeResults([]);
    } finally {
      setYoutubeLoading(false);
    }
  };

  const playYoutube = (item: { id: string; title: string; channel: string }) => {
    setYoutubeActive(item);
    addHistory({ id: item.id, title: item.title, kind: 'youtube', detail: item.channel });
  };

  const downloadDirectFile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rawUrl = directDownloadUrl.trim();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      setDownloadMessage('اكتب رابط تحميل صحيح يبدأ بـ https://');
      return;
    }
    if (parsedUrl.protocol !== 'https:') {
      setDownloadMessage('لأمان جهازك، التحميل المباشر متاح من روابط HTTPS فقط.');
      return;
    }
    if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(parsedUrl.hostname)) {
      setDownloadMessage('لا يمكن تنزيل محتوى YouTube من داخل VYORA. استخدم خيارات YouTube الرسمية إذا كانت متاحة.');
      return;
    }

    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setIsDownloading(true);
    setDownloadProgress(0);
    setDownloadMessage('جاري الاتصال بمصدر الملف...');
    try {
      const response = await fetch(parsedUrl.href, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('مصدر التحميل ردّ بالحالة ' + response.status);
      const contentType = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
      const disposition = response.headers.get('content-disposition') || '';
      const filenameMatch = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
      let fileName = filenameMatch
        ? decodeURIComponent(filenameMatch[1] || filenameMatch[2])
        : decodeURIComponent(parsedUrl.pathname.split('/').pop() || 'VYORA-download');
      if (!/\.(mp3|mp4|wav|m4a|aac|ogg|flac|opus)$/i.test(fileName)) {
        const extensionByType: Record<string, string> = {
          'audio/mpeg': '.mp3',
          'audio/mp4': '.m4a',
          'audio/wav': '.wav',
          'audio/x-wav': '.wav',
          'audio/aac': '.aac',
          'audio/ogg': '.ogg',
          'audio/flac': '.flac',
          'video/mp4': '.mp4',
        };
        fileName += extensionByType[contentType] || '';
      }
      const allowedFile = /\.(mp3|mp4|wav|m4a|aac|ogg|flac|opus)$/i.test(fileName);
      if (!contentType.startsWith('audio/') && contentType !== 'video/mp4' && !allowedFile) {
        throw new Error('الرابط لا يبدو ملفًا صوتيًا أو MP4 مدعومًا.');
      }

      const total = Number(response.headers.get('content-length') || 0);
      if (total > 250 * 1024 * 1024) throw new Error('حجم الملف أكبر من الحد المسموح (250 ميجابايت).');
      let blob: Blob;
      if (response.body) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const result = await reader.read();
          if (result.done) break;
          chunks.push(result.value);
          received += result.value.length;
          if (received > 250 * 1024 * 1024) {
            controller.abort();
            throw new Error('حجم الملف أكبر من الحد المسموح (250 ميجابايت).');
          }
          if (total > 0) setDownloadProgress(Math.min(99, Math.round((received / total) * 100)));
          else setDownloadMessage('تم تنزيل ' + (received / (1024 * 1024)).toFixed(1) + ' ميجابايت...');
        }
        blob = new Blob(chunks, { type: contentType || 'application/octet-stream' });
      } else {
        blob = await response.blob();
      }
      if (!blob.size) throw new Error('الملف المستلم فارغ.');
      if (blob.size > 250 * 1024 * 1024) throw new Error('حجم الملف أكبر من الحد المسموح (250 ميجابايت).');

      const file = new File([blob], fileName, { type: blob.type || contentType || 'application/octet-stream' });
      const tags = await readAudioTags(file);
      const track: Track = {
        id: crypto.randomUUID(),
        name: tags.title || fileName.replace(/\.[^.]+$/, ''),
        fileName,
        artist: tags.artist,
        album: tags.album,
        year: tags.year,
        genre: tags.genre,
        url: URL.createObjectURL(blob),
      };
      await saveTrackFile({ id: track.id, name: track.name, fileName, artist: track.artist, album: track.album, year: track.year, genre: track.genre, file });
      setTracks(old => [...old, track]);
      setDownloadedIds(old => [...old, track.id]);
      if (!activeId) setActiveId(track.id);

      const deviceUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = deviceUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(deviceUrl), 60000);

      setDownloadProgress(100);
      setDownloadMessage('اكتمل التحميل! حُفظت الأغنية داخل مكتبة VYORA، وبدأ تنزيل نسخة إلى مجلد التنزيلات على هاتفك.');
      setDirectDownloadUrl('');
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        setDownloadMessage('تم إلغاء التحميل.');
      } else {
        setDownloadMessage((error as Error).message || 'فشل التحميل. قد يمنع الموقع التحميل المباشر بسبب إعدادات CORS.');
      }
    } finally {
      setIsDownloading(false);
      downloadAbortRef.current = null;
    }
  };

  const cancelDirectDownload = () => {
    downloadAbortRef.current?.abort();
  };

  const removeTrack = async (id: string) => {
    const track = tracks.find(item => item.id === id);
    if (track) URL.revokeObjectURL(track.url);
    setTracks(old => old.filter(item => item.id !== id));
    setDownloadedIds(old => old.filter(item => item !== id));
    setLiked(old => old.filter(item => item !== id));
    setPlaylists(old => old.map(item => ({ ...item, trackIds: item.trackIds.filter(trackId => trackId !== id) })));
    try {
      await deleteSavedTrack(id);
    } catch {
      setLibraryMessage('تعذر حذف النسخة المحفوظة من التخزين المحلي.');
    }
    if (activeId === id) {
      const remaining = tracks.filter(item => item.id !== id);
      setActiveId(remaining[0]?.id || null);
      setPlaying(false);
    }
  };

  const createPlaylist = () => {
    const name = window.prompt('اكتب اسم قائمة التشغيل:')?.trim();
    if (!name) return;
    const playlist = { id: crypto.randomUUID(), name, trackIds: [] };
    setPlaylists(old => [...old, playlist]);
    setSelectedView('playlist:' + playlist.id);
  };

  const addToPlaylist = (track: Track) => {
    if (!playlists.length) {
      createPlaylist();
      setLibraryMessage('أنشئ قائمة تشغيل أولًا، ثم أضف الأغنية إليها.');
      return;
    }
    const choices = playlists.map((item, index) => (index + 1) + '. ' + item.name).join('\n');
    const answer = window.prompt('اختر رقم قائمة التشغيل:\n' + choices);
    const index = Number(answer) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= playlists.length) return;
    const target = playlists[index];
    setPlaylists(old => old.map(item => item.id === target.id
      ? { ...item, trackIds: item.trackIds.includes(track.id) ? item.trackIds : [...item.trackIds, track.id] }
      : item
    ));
    setLibraryMessage('تمت إضافة الأغنية إلى ' + target.name + '.');
  };

  const deletePlaylist = (id: string) => {
    const playlist = playlists.find(item => item.id === id);
    if (!playlist || !window.confirm('حذف قائمة ' + playlist.name + '؟ لن تُحذف ملفات الموسيقى.')) return;
    setPlaylists(old => old.filter(item => item.id !== id));
    setSelectedView('all');
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="VYORA home">
          <span className="brand-mark"><AudioLines size={22} /></span>
          <span>VYORA</span>
        </a>
        <div className="topbar-note"><span className="live-dot" /> مساحتك الموسيقية</div>
        <button className="add-button" onClick={() => inputRef.current?.click()}>
          <Smartphone size={17} /><span>قراءة أغاني الهاتف</span>
        </button>
        <input ref={inputRef} className="hidden-input" type="file" accept="audio/*,video/mp4,.mp3,.mp4,.wav,.m4a,.aac,.ogg,.flac,.opus" multiple onChange={addFiles} />
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span /> YOUR SOUND. YOUR SPACE.</div>
          <h1>اسمعها<br /><em>بطريقتك.</em></h1>
          <p>كل أغانيك في مكان واحد. اختار ملفاتك من جهازك واستمتع بتجربة استماع هادئة وبسيطة.</p>
          <button className="hero-button" onClick={() => inputRef.current?.click()}>
            <Smartphone size={17} /> اختر أغاني من الهاتف
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="vinyl"><div className="vinyl-groove"><div className="vinyl-label"><AudioLines size={30} /></div></div></div>
          <div className="floating-note note-one">♪</div>
          <div className="floating-note note-two">♫</div>
          <div className="art-caption">SOUND IN MOTION <span>✦</span></div>
        </div>
      </section>

      <section className="youtube-section">
        <div className="section-heading">
          <div><div className="eyebrow">DISCOVER ON YOUTUBE</div><h2>ابحث عن أي أغنية أو فنان</h2></div>
        </div>
        <form className="youtube-search" onSubmit={searchYoutube}>
          <input value={youtubeQuery} onChange={event => setYoutubeQuery(event.target.value)} placeholder="اكتب اسم الأغنية أو المطرب..." aria-label="البحث في يوتيوب" maxLength={100} />
          <button type="submit" disabled={youtubeLoading}><Search size={17} /> {youtubeLoading ? 'جاري البحث...' : 'بحث'}</button>
        </form>
        {youtubeError && <p className="youtube-message" role="status">{youtubeError}</p>}
        {youtubeActive && (
          <div className="youtube-player-wrap">
            <div className="youtube-playing-title">{youtubeActive.title}</div>
            <div className="youtube-frame">
              <iframe src={'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(youtubeActive.id)} title={youtubeActive.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            </div>
            <span className="youtube-channel">{youtubeActive.channel}</span>
          </div>
        )}
        {youtubeResults.length > 0 && (
          <div className="youtube-results">
            {youtubeResults.map(item => (
              <div className={'youtube-result ' + (youtubeActive?.id === item.id ? 'selected' : '')} key={item.id}>
                <img src={item.thumbnail} alt="" loading="lazy" />
                <button className="youtube-result-play" onClick={() => playYoutube({ id: item.id, title: item.title, channel: item.channel })}>
                  <span className="youtube-result-copy"><strong>{item.title}</strong><small>{item.channel}</small></span>
                  <Play size={17} />
                </button>
                <button
                  className="youtube-download-option"
                  onClick={() => window.open('https://www.youtube.com/watch?v=' + encodeURIComponent(item.id), '_blank', 'noopener,noreferrer')}
                  title="افتح صفحة YouTube الرسمية لمعرفة خيارات التنزيل المتاحة"
                >
                  <Download size={15} /><span>خيارات YouTube</span>
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="youtube-disclaimer">زر «خيارات YouTube» يفتح الصفحة الرسمية؛ التنزيل متاح فقط إذا وفرته YouTube لحسابك ومحتوى الفيديو. لا يستخرج VYORA صوت YouTube. الملفات المباشرة المسموح بها تُحفظ في مكتبة VYORA دون إنترنت، مع تنزيل نسخة إلى مجلد التنزيلات على الهاتف.</p>
      </section>

      <section className="library-section">
        <div className="section-heading">
          <div><div className="eyebrow">YOUR COLLECTION</div><h2>مكتبتك الموسيقية</h2></div>
          <span className="track-count">{tracks.length} مقطع</span>
        </div>

        <div className="library-layout">
          <aside className="library-sidebar">
            <button className={selectedView === 'all' ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('all')}><Music2 size={16} /> كل الأغاني <span>{tracks.length}</span></button>
            <button className={selectedView === 'phone' ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('phone')}><Smartphone size={16} /> أغاني الهاتف <span>{tracks.filter(track => !downloadedIds.includes(track.id)).length}</span></button>
            <button className={selectedView === 'downloads' ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('downloads')}><Download size={16} /> تحميل الأغاني <span>{downloadedIds.length}</span></button>
            <button className={selectedView === 'favorites' ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('favorites')}><Heart size={16} /> المفضلة <span>{liked.length}</span></button>
            <button className={selectedView === 'history' ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('history')}><Clock3 size={16} /> سجل الاستماع <span>{history.length}</span></button>
            <div className="playlist-heading"><span>قوائم التشغيل</span><button onClick={createPlaylist} aria-label="إنشاء قائمة"><Plus size={16} /></button></div>
            {playlists.map(playlist => (
              <div className="playlist-nav-row" key={playlist.id}>
                <button className={selectedView === 'playlist:' + playlist.id ? 'nav-choice active' : 'nav-choice'} onClick={() => setSelectedView('playlist:' + playlist.id)}><ListMusic size={16} /> {playlist.name}<span>{playlist.trackIds.length}</span></button>
                <button className="playlist-delete" onClick={() => deletePlaylist(playlist.id)} aria-label="حذف القائمة"><Trash2 size={14} /></button>
              </div>
            ))}
          </aside>

          <div className="library-content">
            {selectedView === 'downloads' && (
              <form className="direct-download-form" onSubmit={downloadDirectFile}>
                <div className="direct-download-copy">
                  <strong>تحميل ملف موسيقى مباشر</strong>
                  <span>الصق رابط MP3 أو MP4 مباشر من مصدر يسمح بالتنزيل. سيُحفظ داخل VYORA للاستماع دون إنترنت.</span>
                </div>
                <div className="direct-download-controls">
                  <input type="url" value={directDownloadUrl} onChange={event => setDirectDownloadUrl(event.target.value)} placeholder="https://example.com/song.mp3" aria-label="رابط ملف الموسيقى المباشر" disabled={isDownloading} required />
                  <button type="submit" disabled={isDownloading || !directDownloadUrl.trim()}><Download size={16} /> {isDownloading ? 'جاري التحميل...' : 'تحميل'}</button>
                  {isDownloading && <button type="button" className="download-cancel" onClick={cancelDirectDownload}>إلغاء</button>}
                </div>
                {(isDownloading || downloadMessage) && <div className="download-status" role="status">{isDownloading && <div className="download-progress"><span style={{ width: downloadProgress + '%' }} /></div>}<span>{downloadMessage}{isDownloading && downloadProgress > 0 ? ' ' + downloadProgress + '%' : ''}</span></div>}
              </form>
            )}
            {libraryLoading ? <p className="library-empty">جاري استعادة مكتبتك المحفوظة...</p> : null}
            {selectedView !== 'history' && <div className="library-smart-tools"><Search size={17} /><input value={libraryQuery} onChange={event => setLibraryQuery(event.target.value)} placeholder="ابحث في أغانيك: اسم الأغنية أو الفنان أو الألبوم..." aria-label="البحث داخل المكتبة" /><span>ترتيب ذكي حسب الفنان</span></div>}
            {selectedView === 'history' ? (
              <div className="history-list">
                {history.length === 0 ? <p className="library-empty">لسه مفيش سجل استماع.</p> : history.map(item => (
                  <div className="history-row" key={item.kind + item.id}>
                    <span className="history-icon">{item.kind === 'youtube' ? <Play size={16} /> : <Music2 size={16} />}</span>
                    <span className="history-copy"><strong>{item.title}</strong><small>{item.kind === 'youtube' ? 'YouTube · ' : 'ملف محلي · '}{item.detail}</small></span>
                    <span className="history-date">{new Date(item.playedAt).toLocaleDateString('ar-EG')}</span>
                    {item.kind === 'local' && tracks.some(track => track.id === item.id) && <button className="track-play" onClick={() => selectTrack(item.id)} aria-label="تشغيل من السجل"><Play size={16} /></button>}
                  </div>
                ))}
              </div>
            ) : searchedTracks.length === 0 ? (
              <div className="library-empty">
                {selectedView === 'favorites' ? 'لم تضف أغاني للمفضلة بعد.' : selectedView.startsWith('playlist:') ? 'القائمة فارغة. أضف لها أغاني من المكتبة.' : selectedView === 'downloads' ? 'لم يتم تنزيل ملفات بعد. أضف رابط ملف مباشر من مصدر يسمح بالتنزيل.' : selectedView === 'phone' ? 'لم تختر أغاني من الهاتف بعد. اضغط «قراءة أغاني الهاتف» واختر الملفات.' : 'مكتبتك لسه فاضية. أضف ملفات MP3 أو MP4 من جهازك.'}
                {selectedView === 'all' && <button className="inline-add" onClick={() => inputRef.current?.click()}><FolderUp size={15} /> إضافة موسيقى</button>}
              </div>
            ) : (
              <div className="track-list">
                {searchedTracks.map((track, index) => (
                  <div className={'track-row ' + (track.id === activeId ? 'active' : '')} key={track.id}>
                    <button className="track-play" onClick={() => track.id === activeId ? togglePlay() : selectTrack(track.id)} aria-label="تشغيل">
                      {track.id === activeId && playing ? <Pause size={17} /> : <Play size={17} />}
                    </button>
                    <div className="track-art"><Music2 size={19} /></div>
                    <div className="track-info"><strong>{track.name}</strong><span>{[track.artist, track.album, track.year].filter(Boolean).join(' · ') || track.fileName}</span></div>
                    <button className="playlist-add-button" onClick={() => addToPlaylist(track)} aria-label="إضافة لقائمة تشغيل"><ListMusic size={16} /></button>
                    <button className={'like-button ' + (liked.includes(track.id) ? 'liked' : '')} onClick={() => setLiked(old => old.includes(track.id) ? old.filter(id => id !== track.id) : [...old, track.id])} aria-label="إعجاب">
                      <Heart size={17} fill={liked.includes(track.id) ? 'currentColor' : 'none'} />
                    </button>
                    <button className="remove-button" onClick={() => removeTrack(track.id)} aria-label="حذف من المكتبة"><X size={16} /></button>
                    <span className="track-index">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {libraryMessage && <p className="library-message" role="status">{libraryMessage}</p>}
      </section>

      <footer className="player">
        <div className="now-playing">
          <div className="mini-art"><Disc3 size={22} /></div>
          <div className="now-info"><strong>{activeTrack?.name || 'لم يتم اختيار مقطع'}</strong><span>{activeTrack ? [activeTrack.artist, activeTrack.album].filter(Boolean).join(' · ') || activeTrack.fileName : 'اختار موسيقاك وابدأ'}</span></div>
          <button className="expand-player-button" onClick={() => setExpandedPlayer(true)} aria-label="فتح شاشة التشغيل"><Maximize2 size={16} /></button>
        </div>
        <div className="player-center">
          <div className="controls">
            <button className="control-button" onClick={() => moveTrack(-1)} aria-label="السابق"><SkipBack size={19} /></button>
            <button className="main-play" onClick={togglePlay} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
            <button className="control-button" onClick={() => moveTrack(1)} aria-label="التالي"><SkipForward size={19} /></button>
          </div>
          <div className="timeline">
            <span>{formatTime(current)}</span>
            <input aria-label="موضع التشغيل" type="range" min="0" max={duration || 0} value={Math.min(current, duration || 0)} onChange={event => {
              if (audioRef.current) audioRef.current.currentTime = Number(event.target.value);
              setCurrent(Number(event.target.value));
            }} />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <div className="volume-control">
          <button className="control-button" onClick={() => setMuted(value => !value)} aria-label="كتم الصوت">{muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
          <input aria-label="مستوى الصوت" type="range" min="0" max="1" step="0.01" value={muted ? 0 : volume} onChange={event => {
            setVolume(Number(event.target.value));
            setMuted(false);
          }} />
        </div>
      </footer>

      {expandedPlayer && (
        <div className="expanded-player" role="dialog" aria-modal="true" aria-label="شاشة تشغيل الموسيقى">
          <button className="expanded-close" onClick={() => setExpandedPlayer(false)} aria-label="تصغير المشغل"><Minimize2 size={20} /></button>
          <div className="expanded-record"><div className="expanded-record-center"><AudioLines size={48} /></div></div>
          <div className="expanded-track-name">{activeTrack?.name || 'اختر أغنية من مكتبتك'}</div>
          <div className="expanded-track-subtitle">{[activeTrack?.artist, activeTrack?.album].filter(Boolean).join(' · ') || 'VYORA · مشغل الموسيقى الخاص بك'}</div>
          <div className="expanded-timeline">
            <input aria-label="موضع التشغيل" type="range" min="0" max={duration || 0} value={Math.min(current, duration || 0)} onChange={event => {
              if (audioRef.current) audioRef.current.currentTime = Number(event.target.value);
              setCurrent(Number(event.target.value));
            }} />
            <div><span>{formatTime(current)}</span><span>{formatTime(duration)}</span></div>
          </div>
          <div className="expanded-controls">
            <button className="control-button" onClick={() => moveTrack(-1)} aria-label="السابق"><SkipBack size={25} /></button>
            <button className="expanded-play" onClick={togglePlay} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>{playing ? <Pause size={27} fill="currentColor" /> : <Play size={27} fill="currentColor" />}</button>
            <button className="control-button" onClick={() => moveTrack(1)} aria-label="التالي"><SkipForward size={25} /></button>
          </div>
          <div className="expanded-volume"><Volume2 size={17} /><input aria-label="مستوى الصوت" type="range" min="0" max="1" step="0.01" value={muted ? 0 : volume} onChange={event => { setVolume(Number(event.target.value)); setMuted(false); }} /></div>
        </div>
      )}

      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={event => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={event => setDuration(event.currentTarget.duration || 0)}
        onEnded={() => moveTrack(1)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
      <div className="footer-note"><ListMusic size={14} /> اختر ملفات الموسيقى من هاتفك عبر مدير الملفات؛ يحتفظ VYORA بنسخة محلية للاستماع دون إنترنت ولا يفحص مساحة الهاتف تلقائيًا.</div>
    </main>
  );
}

export default App;
