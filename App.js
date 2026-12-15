import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  PanResponder,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';

const { width } = Dimensions.get('window');
const SWIPE_THRESHOLD = 100;

export default function App() {
  const [hasPermission, setHasPermission] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [index, setIndex] = useState(0);
  const [starred, setStarred] = useState([]);
  const [trashed, setTrashed] = useState([]);
  const [history, setHistory] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  const pan = useRef(new Animated.ValueXY()).current;

  const loadGallery = async () => {
    try {
      setStatusMsg('');
      const { status } = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
      setHasPermission(status === 'granted');
      if (status !== 'granted') return;

      const media = await MediaLibrary.getAssetsAsync({
        first: 40,
        mediaType: [MediaLibrary.MediaType.photo],
        sortBy: [[MediaLibrary.SortBy.creationTime, false]],
      });
      setPhotos(media.assets || []);
      setIndex(0);
      setStarred([]);
      setTrashed([]);
      setHistory([]);
      if (!media.assets || media.assets.length === 0) {
        setStatusMsg('Gallery returned 0 photos.');
      }
    } catch (e) {
      setHasPermission(true);
      setStatusMsg('Load error: ' + e.message);
    }
  };

  useEffect(() => {
    loadGallery();
  }, []);

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: Animated.event([null, { dx: pan.x }], {
      useNativeDriver: false,
    }),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx > SWIPE_THRESHOLD) completeSwipe('right');
      else if (gesture.dx < -SWIPE_THRESHOLD) completeSwipe('left');
      else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
    },
  });

  const completeSwipe = (direction) => {
    const currentPhoto = photos[index];
    if (!currentPhoto) return;

    Animated.timing(pan, {
      toValue: { x: direction === 'right' ? width + 100 : -width - 100, y: 0 },
      duration: 220,
      useNativeDriver: false,
    }).start(() => {
      if (direction === 'right') setStarred((p) => [...p, currentPhoto]);
      else setTrashed((p) => [...p, currentPhoto]);
      setHistory((h) => [...h, { action: direction, photo: currentPhoto }]);
      pan.setValue({ x: 0, y: 0 });
      setIndex((p) => p + 1);
    });
  };

  const undoLast = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    if (last.action === 'right') {
      setStarred((p) => p.filter((item) => item.id !== last.photo.id));
    } else {
      setTrashed((p) => p.filter((item) => item.id !== last.photo.id));
    }
    setIndex((i) => Math.max(0, i - 1));
  };

  const confirmAndDelete = () => {
    if (trashed.length === 0) return;
    Alert.alert(
      'Delete Photos?',
      `Permanently delete ${trashed.length} trashed photos from your phone gallery?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            try {
              const ids = trashed.map((p) => p.id);
              const ok = await MediaLibrary.deleteAssetsAsync(ids);
              if (ok) {
                setStatusMsg(`Deleted ${trashed.length} photos from your gallery!`);
                setTrashed([]);
              }
            } catch (e) {
              setStatusMsg('Could not delete: ' + e.message);
            }
          },
        },
      ]
    );
  };

  if (hasPermission === null) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color="#fbbf24" /></SafeAreaView>;
  }
  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>Photo permission needed</Text>
        <TouchableOpacity style={styles.reloadBtn} onPress={loadGallery}>
          <Text style={styles.reloadText}>Try Again</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const currentPhoto = photos[index];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>SwipeClean</Text>
        <Text style={styles.sub}>🗑️ {trashed.length}   ⭐ {starred.length}</Text>
      </View>

      {currentPhoto ? (
        <>
          <Animated.View
            {...panResponder.panHandlers}
            style={[styles.card, {
              transform: [
                { translateX: pan.x },
                { rotate: pan.x.interpolate({ inputRange: [-200, 0, 200], outputRange: ['-12deg', '0deg', '12deg'] }) },
              ],
            }]}
          >
            <Image source={{ uri: currentPhoto.uri }} style={styles.image} />
          </Animated.View>
          <View style={styles.buttons}>
            <TouchableOpacity style={[styles.btn, styles.trashBtn]} onPress={() => completeSwipe('left')}>
              <Text style={styles.btnText}>✕</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.undoBtn, history.length === 0 && { opacity: 0.3 }]}
              disabled={history.length === 0}
              onPress={undoLast}
            >
              <Text style={styles.undoText}>↩️</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.starBtn]} onPress={() => completeSwipe('right')}>
              <Text style={styles.btnText}>⭐</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <View style={styles.summary}>
          <Text style={styles.title}>Round Complete!</Text>
          <Text style={styles.sub}>Starred ⭐: {starred.length} • Trashed 🗑️: {trashed.length}</Text>
          {trashed.length > 0 && (
            <TouchableOpacity style={styles.deleteBtn} onPress={confirmAndDelete}>
              <Text style={styles.deleteText}>Confirm & Delete {trashed.length} Photos</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.reloadBtn} onPress={loadGallery}>
            <Text style={styles.reloadText}>Reload Photos</Text>
          </TouchableOpacity>
          {!!statusMsg && <Text style={styles.status}>{statusMsg}</Text>}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617', padding: 16, justifyContent: 'space-between' },
  center: { flex: 1, backgroundColor: '#020617', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#94a3b8', fontSize: 15, textAlign: 'center', marginTop: 4 },
  card: { height: '68%', borderRadius: 24, overflow: 'hidden', backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#334155' },
  image: { width: '100%', height: '100%', resizeMode: 'cover' },
  buttons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22, paddingBottom: 16 },
  btn: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  trashBtn: { backgroundColor: '#0f172a', borderColor: '#f43f5e' },
  starBtn: { backgroundColor: '#0f172a', borderColor: '#fbbf24' },
  undoBtn: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 26, color: '#fff' },
  undoText: { fontSize: 20 },
  summary: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  deleteBtn: { backgroundColor: '#e11d48', paddingVertical: 14, paddingHorizontal: 22, borderRadius: 16, marginTop: 8 },
  deleteText: { color: '#fff', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  reloadBtn: { backgroundColor: '#1e293b', paddingVertical: 12, paddingHorizontal: 22, borderRadius: 14, borderWidth: 1, borderColor: '#475569' },
  reloadText: { color: '#f8fafc', fontWeight: '700', fontSize: 14 },
  status: { color: '#34d399', fontSize: 14, fontWeight: '600', marginTop: 8, textAlign: 'center' },
});
