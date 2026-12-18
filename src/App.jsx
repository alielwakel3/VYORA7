import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines, Disc3, FolderUp, Heart, ListMusic, Music2, Pause,
  Play, SkipBack, SkipForward, Volume2, VolumeX, X
} from 'lucide-react';

const formatTime = (value) => {
  if (!Number.isFinite(value)) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60).toString().padStart(2, '0');
  return minutes + ':' + seconds;
};

export default function App() {
  const [tracks, setTracks] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [liked, setLiked] = useState([]);
  const audioRef = useRef(null);
  const inputRef = useRef(null);
  const shouldPlayRef = useRef(false);
  const tracksRef = useRef(tracks);
  const activeTrack = useMemo(() => tracks.find((track) => track.id === activeId) || null, [tracks, activeId]);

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
  }, [activeId]);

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
    tracksRef.current.forEach((track) => URL.revokeObjectURL(track.url));
  }, []);

  const addFiles = (event) => {
    const files = Array.from(event.target.files || []).filter((file) =>
      file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(file.name)
    );
    if (!files.length) return;
    const added = files.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name.replace(/\.[^.]+$/, ''),
      fileName: file.name,
      url: URL.createObjectURL(file)
    }));
    setTracks((old) => [...old, ...added]);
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
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const selectTrack = (id) => {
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

  const moveTrack = (direction) => {
    if (!tracks.length) return;
    const index = tracks.findIndex((track) => track.id === activeId);
    const next = (index + direction + tracks.length) % tracks.length;
    selectTrack(tracks[next].id);
  };

  const removeTrack = (id) => {
    const track = tracks.find((item) => item.id === id);
    if (track) URL.revokeObjectURL(track.url);
    const remaining = tracks.filter((item) => item.id !== id);
    setTracks(remaining);
    if (activeId === id) {
      setActiveId(remaining[0]?.id || null);
      setPlaying(false);
    }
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
          <FolderUp size={17} /><span>إضافة موسيقى</span>
        </button>
        <input ref={inputRef} className="hidden-input" type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus" multiple onChange={addFiles} />
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span /> YOUR SOUND. YOUR SPACE.</div>
          <h1>اسمعها<br /><em>بطريقتك.</em></h1>
          <p>كل أغانيك في مكان واحد. اختار ملفاتك من جهازك واستمتع بتجربة استماع هادئة وبسيطة.</p>
          <button className="hero-button" onClick={() => inputRef.current?.click()}>
            <Play size={17} fill="currentColor" /> ابدأ الاستماع
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="vinyl"><div className="vinyl-groove"><div className="vinyl-label"><AudioLines size={30} /></div></div></div>
          <div className="floating-note note-one">♪</div><div className="floating-note note-two">♫</div>
          <div className="art-caption">SOUND IN MOTION <span>✦</span></div>
        </div>
      </section>

      <section className="library-section">
        <div className="section-heading">
          <div><div className="eyebrow">YOUR COLLECTION</div><h2>مكتبتك الموسيقية</h2></div>
          <span className="track-count">{tracks.length} مقطع</span>
        </div>
        {tracks.length === 0 ? (
          <button className="empty-state" onClick={() => inputRef.current?.click()}>
            <span className="empty-icon"><Disc3 size={30} /></span>
            <strong>مكتبتك لسه فاضية</strong>
            <span>اضغط هنا لاختيار ملفات MP3 أو أي ملفات صوتية من جهازك</span>
            <span className="empty-link">اختار ملفاتك <FolderUp size={15} /></span>
          </button>
        ) : (
          <div className="track-list">
            {tracks.map((track, index) => (
              <div className={'track-row ' + (track.id === activeId ? 'active' : '')} key={track.id}>
                <button className="track-play" onClick={() => track.id === activeId ? togglePlay() : selectTrack(track.id)} aria-label="تشغيل">
                  {track.id === activeId && playing ? <Pause size={17} /> : <Play size={17} />}
                </button>
                <div className="track-art"><Music2 size={19} /></div>
                <div className="track-info"><strong>{track.name}</strong><span>{track.fileName}</span></div>
                <button className={'like-button ' + (liked.includes(track.id) ? 'liked' : '')} onClick={() => setLiked((old) => old.includes(track.id) ? old.filter((id) => id !== track.id) : [...old, track.id])} aria-label="إعجاب"><Heart size={17} fill={liked.includes(track.id) ? 'currentColor' : 'none'} /></button>
                <button className="remove-button" onClick={() => removeTrack(track.id)} aria-label="حذف من القائمة"><X size={16} /></button>
                <span className="track-index">{String(index + 1).padStart(2, '0')}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="player">
        <div className="now-playing">
          <div className="mini-art"><Disc3 size={22} /></div>
          <div className="now-info"><strong>{activeTrack?.name || 'لم يتم اختيار مقطع'}</strong><span>{activeTrack ? 'ملف من جهازك' : 'اختار موسيقاك وابدأ'}</span></div>
        </div>
        <div className="player-center">
          <div className="controls">
            <button className="control-button" onClick={() => moveTrack(-1)} aria-label="السابق"><SkipBack size={19} /></button>
            <button className="main-play" onClick={togglePlay} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>{playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
            <button className="control-button" onClick={() => moveTrack(1)} aria-label="التالي"><SkipForward size={19} /></button>
          </div>
          <div className="timeline">
            <span>{formatTime(current)}</span>
            <input aria-label="موضع التشغيل" type="range" min="0" max={duration || 0} value={Math.min(current, duration || 0)} onChange={(e) => { audioRef.current.currentTime = Number(e.target.value); setCurrent(Number(e.target.value)); }} />
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <div className="volume-control">
          <button className="control-button" onClick={() => setMuted((value) => !value)} aria-label="كتم الصوت">{muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
          <input aria-label="مستوى الصوت" type="range" min="0" max="1" step="0.01" value={muted ? 0 : volume} onChange={(e) => { setVolume(Number(e.target.value)); setMuted(false); }} />
        </div>
      </footer>
      <audio ref={audioRef} onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)} onEnded={() => moveTrack(1)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="footer-note"><ListMusic size={14} /> ملفاتك تعمل محليًا على جهازك — لا يتم رفعها إلى خادم في هذه النسخة.</div>
    </main>
  );
}
