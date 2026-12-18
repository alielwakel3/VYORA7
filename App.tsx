// Native VYORA Android milestone — automatic device music-library scanning.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, SafeAreaView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

type Song = { id: string; uri: string; filename: string; title: string; artist: string; album: string; duration: number };

function parseName(filename: string) {
  const clean = filename.replace(/\.[^.]+$/, '');
  const parts = clean.split(/\s+-\s+/);
  return parts.length > 1
    ? { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() }
    : { artist: 'فنان غير معروف', title: clean };
}

export default function App() {
  const [permission, requestPermission] = MediaLibrary.usePermissions({ granularPermissions: ['audio'] });
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState<Song | null>(null);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  const scanLibrary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let after: string | undefined;
      let hasNextPage = true;
      const found: Song[] = [];
      while (hasNextPage) {
        const page = await MediaLibrary.getAssetsAsync({
          first: 500,
          after,
          mediaType: MediaLibrary.MediaType.audio,
          sortBy: [[MediaLibrary.SortBy.creationTime, false]],
        });
        for (const asset of page.assets) {
          const parsed = parseName(asset.filename);
          found.push({
            id: asset.id,
            uri: asset.uri,
            filename: asset.filename,
            title: parsed.title,
            artist: parsed.artist,
            album: 'ألبوم غير معروف',
            duration: asset.duration || 0,
          });
        }
        hasNextPage = page.hasNextPage;
        after = page.endCursor || undefined;
        if (!after) break;
      }
      setSongs(found);
      if (found.length === 0) setError('لم يتم العثور على ملفات صوتية. تأكد أن الهاتف يحتوي على أغاني وأنك سمحت بالوصول.');
    } catch (e) {
      setError('تعذر قراءة مكتبة الهاتف. راجع إذن الوصول ثم حاول تحديث المكتبة.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => {});
    if (permission?.granted) scanLibrary();
    else if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission?.granted, scanLibrary, requestPermission]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && permission?.granted) scanLibrary();
    });
    return () => sub.remove();
  }, [permission?.granted, scanLibrary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return songs.filter(song => !q || [song.title, song.artist, song.album, song.filename].some(v => v.toLocaleLowerCase().includes(q)));
  }, [songs, query]);

  const playSong = async (song: Song) => {
    try {
      setCurrent(song);
      player.replace({ uri: song.uri });
      player.setActiveForLockScreen(true, { title: song.title, artist: song.artist, albumTitle: song.album }, { showNextTrack: true, showPreviousTrack: true });
      player.play();
    } catch {
      setError('تعذر تشغيل الملف. قد تكون صيغته غير مدعومة.');
    }
  };

  const playNext = () => {
    if (!current || songs.length === 0) return;
    const index = songs.findIndex(s => s.id === current.id);
    playSong(songs[(index + 1) % songs.length]);
  };
  const playPrevious = () => {
    if (!current || songs.length === 0) return;
    const index = songs.findIndex(s => s.id === current.id);
    playSong(songs[(index - 1 + songs.length) % songs.length]);
  };
  const fmt = (n: number) => {
    const s = Math.floor(n || 0);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  if (!permission?.granted) {
    return <SafeAreaView style={styles.center}><StatusBar barStyle="light-content" /><Text style={styles.logo}>VYORA</Text><Text style={styles.heading}>مكتبتك الموسيقية</Text><Text style={styles.sub}>اسمح للتطبيق بقراءة ملفات الصوت ليعرض أغاني هاتفك تلقائيًا.</Text><Pressable style={styles.primary} onPress={() => requestPermission()}><Text style={styles.primaryText}>السماح بقراءة الأغاني</Text></Pressable><Text style={styles.muted}>لن يتم رفع ملفاتك إلى الإنترنت.</Text></SafeAreaView>;
  }

  return <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="light-content" />
    <View style={styles.header}><View><Text style={styles.logo}>VYORA</Text><Text style={styles.sub}>موسيقاك كلها في مكان واحد</Text></View><Pressable style={styles.refresh} onPress={scanLibrary}><Text style={styles.refreshText}>تحديث ↻</Text></Pressable></View>
    <View style={styles.stats}><Text style={styles.statNumber}>{songs.length}</Text><Text style={styles.statLabel}>أغنية على هاتفك</Text></View>
    <TextInput value={query} onChangeText={setQuery} placeholder="ابحث عن أغنية أو فنان..." placeholderTextColor="#8D879F" style={styles.search} />
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#B69CFF" /><Text style={styles.sub}>جاري فحص مكتبة الهاتف...</Text></View> : error ? <Text style={styles.error}>{error}</Text> : null}
    <FlatList data={filtered} keyExtractor={item => item.id} contentContainerStyle={styles.list} renderItem={({item}) => <Pressable onPress={() => playSong(item)} style={[styles.song, current?.id === item.id && styles.songActive]}><View style={styles.cover}><Text style={styles.coverIcon}>♫</Text></View><View style={styles.songText}><Text numberOfLines={1} style={styles.songTitle}>{item.title}</Text><Text numberOfLines={1} style={styles.songArtist}>{item.artist} · {item.album}</Text></View><Text style={styles.duration}>{fmt(item.duration)}</Text><Text style={styles.playIcon}>▶</Text></Pressable>} ListEmptyComponent={!loading ? <Text style={styles.muted}>لا توجد نتائج مطابقة.</Text> : null} />
    {current && <View style={styles.player}><View style={styles.playerText}><Text numberOfLines={1} style={styles.songTitle}>{current.title}</Text><Text style={styles.songArtist}>{current.artist} · {fmt(status.currentTime)} / {fmt(status.duration)}</Text></View><Pressable onPress={playPrevious} style={styles.control}><Text style={styles.controlText}>|◀</Text></Pressable><Pressable onPress={() => status.playing ? player.pause() : player.play()} style={styles.bigControl}><Text style={styles.controlText}>{status.playing ? 'Ⅱ' : '▶'}</Text></Pressable><Pressable onPress={playNext} style={styles.control}><Text style={styles.controlText}>▶|</Text></Pressable></View>}
    <Text style={styles.footer}>يتم فحص الأغاني من الهاتف تلقائيًا عند فتح التطبيق.</Text>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#0D0B14',paddingHorizontal:18,paddingTop:14},
  center:{flex:1,backgroundColor:'#0D0B14',alignItems:'center',justifyContent:'center',padding:28},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:22},
  logo:{fontSize:28,fontWeight:'900',letterSpacing:4,color:'#C7B5FF'},
  heading:{fontSize:23,fontWeight:'800',color:'#FFFFFF',marginTop:20},
  sub:{fontSize:13,color:'#A49CB7',marginTop:5},
  refresh:{paddingVertical:10,paddingHorizontal:14,borderRadius:12,backgroundColor:'#211B31'},
  refreshText:{color:'#D8CCFF',fontWeight:'700'},
  stats:{flexDirection:'row',alignItems:'baseline',gap:8,marginBottom:14},
  statNumber:{fontSize:30,fontWeight:'900',color:'#FFFFFF'},
  statLabel:{color:'#A49CB7',fontSize:13},
  search:{height:48,borderRadius:14,backgroundColor:'#1B1725',borderWidth:1,borderColor:'#30283E',paddingHorizontal:15,color:'#FFFFFF',marginBottom:14,textAlign:'right'},
  list:{paddingBottom:140},
  song:{flexDirection:'row',alignItems:'center',padding:11,borderRadius:15,marginBottom:8,backgroundColor:'#17131F',gap:11},
  songActive:{borderWidth:1,borderColor:'#8E70D8',backgroundColor:'#211A30'},
  cover:{width:46,height:46,borderRadius:12,backgroundColor:'#302447',alignItems:'center',justifyContent:'center'},
  coverIcon:{fontSize:25,color:'#CBB9FF'},
  songText:{flex:1},
  songTitle:{fontSize:14,fontWeight:'800',color:'#FFFFFF'},
  songArtist:{fontSize:11,color:'#A49CB7',marginTop:4},
  duration:{fontSize:11,color:'#898197'},
  playIcon:{color:'#C7B5FF',fontSize:13},
  player:{position:'absolute',bottom:24,left:18,right:18,backgroundColor:'#29213A',borderRadius:18,padding:13,flexDirection:'row',alignItems:'center',gap:14,borderWidth:1,borderColor:'#59467C'},
  playerText:{flex:1},
  control:{padding:8},
  bigControl:{width:42,height:42,borderRadius:21,backgroundColor:'#C7B5FF',alignItems:'center',justifyContent:'center'},
  controlText:{color:'#FFFFFF',fontWeight:'900',fontSize:16},
  footer:{color:'#766E85',fontSize:10,textAlign:'center',paddingBottom:8},
  primary:{backgroundColor:'#A98BEA',paddingVertical:15,paddingHorizontal:28,borderRadius:14,marginTop:22},
  primaryText:{color:'#170F25',fontWeight:'900',fontSize:15},
  muted:{color:'#8D879F',textAlign:'center',marginTop:14},
  error:{color:'#F0B5B5',textAlign:'center',marginVertical:10}
});
