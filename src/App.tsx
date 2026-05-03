import React, { useState, useEffect, FormEvent } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  onSnapshot,
  query,
  collection,
  orderBy,
  limit,
  addDoc,
  serverTimestamp,
  deleteDoc,
  updateDoc,
  where,
  collectionGroup
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import firebaseConfig from './lib/firebaseConfig';
import { fetchDogParks, fetchWaterFountains } from './services/viennaData';
import { DogPark, UserProfile, CheckIn, WaterFountain } from './types';
import Map from './components/Map';
import ParkDetails from './components/ParkDetails';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Dog, 
  Settings, 
  LogOut, 
  ChevronRight, 
  Search,
  User as UserIcon,
  Locate,
  Droplets,
  Info,
  TrendingUp,
  X,
  Terminal,
  RefreshCw,
  Sparkles,
  Map as MapIcon,
  MessageSquare,
  Users,
  Send,
  ShieldCheck,
  ShieldAlert,
  Syringe,
  ClipboardList,
  CheckCircle2,
  Flame,
  MessageCircle,
  Clock,
  Calendar,
  Phone
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DOG_FACTS = [
  "Vienna has over 55,000 registered dogs!",
  "There are more than 170 dog zones (Hundezonen) in Vienna.",
  "Public transport is dog-friendly, but they need a ticket and a muzzle.",
  "The Prater Dog Park is one of the largest in the city.",
  "Vienna is often ranked as one of the most dog-friendly cities in the world.",
  "Every Hundezone in Vienna is checked regularly for safety and cleanliness.",
  "Dog taxes in Vienna contribute to the maintenance of pet infrastructure."
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [parks, setParks] = useState<DogPark[]>([]);
  const [water, setWater] = useState<WaterFountain[]>([]);
  const [selectedPark, setSelectedPark] = useState<DogPark | null>(null);
  const [activeCheckIn, setActiveCheckIn] = useState<CheckIn | null>(null);
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [dogNameInput, setDogNameInput] = useState('');
  const [dogBreedInput, setDogBreedInput] = useState('');
  const [dogTemperamentInput, setDogTemperamentInput] = useState<UserProfile['temperament']>('playful');
  const [isInsuredInput, setIsInsuredInput] = useState(false);
  const [chipNumberInput, setChipNumberInput] = useState('');
  const [vaccinesInput, setVaccinesInput] = useState('');
  const [lastVetVisitInput, setLastVetVisitInput] = useState('');
  const [specialNotesInput, setSpecialNotesInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [showWater, setShowWater] = useState(false);
  const [logs, setLogs] = useState<{msg: string, type: 'info' | 'error' | 'success'}[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [globalMessages, setGlobalMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [currentFactIndex, setCurrentFactIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<'map' | 'community' | 'profile'>('map');
  const [showPopular, setShowPopular] = useState(false);
  const [selectedDistrict, setSelectedDistrict] = useState<string | 'All'>('All');
  const [globalCounts, setGlobalCounts] = useState<Record<string, number>>({});
  const [onlineDogs, setOnlineDogs] = useState<any[]>([]);
  const [globalSchedules, setGlobalSchedules] = useState<any[]>([]);
  const [zoom, setZoom] = useState(13);
  const [mapCenter, setMapCenter] = useState<[number, number]>([48.2082, 16.3738]);
  const [friendships, setFriendships] = useState<any[]>([]);
  const [phoneNumberInput, setPhoneNumberInput] = useState('');

  const addLog = (msg: string, type: 'info' | 'error' | 'success' = 'info') => {
    setLogs(prev => [{ msg: `[${new Date().toLocaleTimeString()}] ${msg}`, type }, ...prev].slice(0, 50));
  };

  useEffect(() => {
    // Listen to GLOBAL SCHEDULES
    const q = query(
      collectionGroup(db, 'schedules'),
      where('startTime', '>=', new Date()),
      orderBy('startTime', 'asc'),
      limit(20)
    );
    const unsubscribeSchedules = onSnapshot(q, (snapshot) => {
      setGlobalSchedules(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error: any) => {
      console.error("Global Schedule Error:", error);
      if (error.code === 'resource-exhausted') {
        addLog('Firestore Quota Exceeded (Daily Free Tier). Try again tomorrow!', 'error');
      }
    });
    return () => unsubscribeSchedules();
  }, []);

  useEffect(() => {
    // Listen to GLOBAL MESSAGES
    const q = query(
      collection(db, 'globalMessages'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setGlobalMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).reverse());
    });

    // Listen to FRIENDSHIPS
    let unsubscribeFriendships = () => {};
    if (user) {
      const qf = query(
        collection(db, 'friendships'),
        where('uids', 'array-contains', user.uid)
      );
      unsubscribeFriendships = onSnapshot(qf, (snapshot) => {
        setFriendships(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
    }

    return () => {
      unsubscribe();
      unsubscribeFriendships();
    };
  }, [user?.uid]);

  useEffect(() => {
    // Listen to ACTIVE CHECKINS globally
    const q = query(
      collection(db, 'activeCheckins'),
      where('timestamp', '>', new Date(Date.now() - 3 * 60 * 60 * 1000)) // Last 3 hours
    );
    const unsubscribeGlobal = onSnapshot(q, (snapshot) => {
      const counts: Record<string, number> = {};
      const dogs: any[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        if (data.parkId) {
          counts[data.parkId] = (counts[data.parkId] || 0) + 1;
        }
        dogs.push({ id: doc.id, ...data });
      });
      setGlobalCounts(counts);
      setOnlineDogs(dogs);
    }, (error) => {
      console.error("Online Status Error:", error);
      addLog("Failed to sync pup pack status.", "error");
    });
    return () => unsubscribeGlobal();
  }, []);

  useEffect(() => {
    // 1. Fetch Parks & Water
    const fetchData = async () => {
      addLog('Booting WienWuff OGD Engine...', 'info');
      try {
        const [parksData, waterData] = await Promise.all([
          fetchDogParks(),
          fetchWaterFountains()
        ]);
        setParks(parksData);
        setWater(waterData);
        addLog(`Sync Complete! Loaded ${parksData.length} Dog Parks.`, 'success');
      } catch (err) {
        addLog('Initial fetch failed.', 'error');
      }
    };
    fetchData();

    // 2. Auth State
    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        addLog(`User authenticated: ${fbUser.displayName}`, 'success');
        const userDoc = await getDoc(doc(db, 'users', fbUser.uid));
        if (userDoc.exists()) {
          const profile = userDoc.data() as UserProfile;
          setUser(profile);
          setDogNameInput(profile.dogName);
          setDogBreedInput(profile.breed || '');
          setDogTemperamentInput(profile.temperament || 'playful');
          setIsInsuredInput(profile.isInsured || false);
          setChipNumberInput(profile.chipNumber || '');
          setVaccinesInput(profile.vaccines || '');
          setLastVetVisitInput(profile.lastVetVisit || '');
          setSpecialNotesInput(profile.specialNotes || '');
          setPhoneNumberInput(profile.phoneNumber || '');
          if (!profile.dogName) setShowProfileSetup(true);
          
          const unsubscribeCheckIn = onSnapshot(doc(db, 'activeCheckins', fbUser.uid), (snapshot) => {
            if (snapshot.exists()) {
              setActiveCheckIn({ id: snapshot.id, ...snapshot.data() } as CheckIn);
            } else {
              setActiveCheckIn(null);
            }
          });
          setLoading(false);
          return () => unsubscribeCheckIn();
        } else {
          setUser({ uid: fbUser.uid, displayName: fbUser.displayName || 'Human', dogName: '', photoURL: fbUser.photoURL || undefined });
          setShowProfileSetup(true);
          setLoading(false);
        }
      } else {
        setUser(null);
        setActiveCheckIn(null);
        setLoading(false);
      }
    });

    // 3. Fact rotation
    const interval = setInterval(() => {
      setCurrentFactIndex((prev) => (prev + 1) % DOG_FACTS.length);
    }, 10000);

    return () => {
      unsubscribeAuth();
      clearInterval(interval);
    };
  }, []);

  const handleSendGlobalMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !newMessage.trim() || !activeCheckIn) {
      if (!activeCheckIn) addLog('Paws! You must be checked in to a park to bark in the community.', 'error');
      return;
    }
    try {
      await addDoc(collection(db, 'globalMessages'), {
        userId: user.uid,
        dogName: user.dogName,
        parkName: activeCheckIn.parkName,
        parkId: activeCheckIn.parkId,
        text: newMessage,
        timestamp: serverTimestamp()
      });
      setNewMessage('');
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefreshData = async () => {
    setIsRefreshing(true);
    try {
      const parksData = await fetchDogParks();
      if (parksData.length > 0) setParks(parksData);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error('Login error:', error);
      if (error.code === 'auth/unauthorized-domain') {
        addLog('Login Failed: Domain not authorized. Add your Vercel URL to "Authorized Domains" in Firebase console.', 'error');
      } else if (error.code === 'auth/operation-not-allowed') {
        addLog('Login Failed: Google provider not enabled. Enable it in Firebase Console > Authentication > Sign-in method.', 'error');
      } else if (error.code === 'auth/popup-closed-by-user') {
        addLog('Login Cancelled: Popup closed.', 'info');
      } else {
        addLog(`Login Failed: ${error.message}`, 'error');
      }
    }
  };

  const handleSaveProfile = async () => {
    if (!user || !dogNameInput.trim()) return;
    const updatedProfile: UserProfile = { 
      ...user, 
      dogName: dogNameInput, 
      breed: dogBreedInput, 
      temperament: dogTemperamentInput,
      isInsured: isInsuredInput,
      chipNumber: chipNumberInput,
      vaccines: vaccinesInput,
      lastVetVisit: lastVetVisitInput,
      specialNotes: specialNotesInput,
      phoneNumber: phoneNumberInput
    };
    try {
      await setDoc(doc(db, 'users', user.uid), updatedProfile);
      setUser(updatedProfile);
      setShowProfileSetup(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleLocate = () => {
    if ("geolocation" in navigator) {
      setIsLocating(true);
      addLog('Sniffing out your exact coordinates! 🦴', 'info');
      
      const options = {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 5000
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          setUserLocation([latitude, longitude]);
          setMapCenter([latitude, longitude]);
          setZoom(17);
          setActiveTab('map');
          setIsLocating(false);
          addLog(`Location locked! Dog ears up. (Acc: ${Math.round(accuracy)}m)`, 'success');
          
          // Automatically find nearest park
          let nearest: DogPark | null = null;
          let minDist = Infinity;
          parks.forEach(p => {
            const d = Math.sqrt(Math.pow(p.location[0] - latitude, 2) + Math.pow(p.location[1] - longitude, 2));
            if (d < minDist) {
              minDist = d;
              nearest = p;
            }
          });
          if (nearest) {
            setSelectedPark(nearest);
            addLog(`Sniffed out ${nearest.name} just around the corner!`, 'success');
          }
        },
        (error) => {
          setIsLocating(false);
          console.error("GPS Error:", error);
          let errorMsg = 'GPS failed';
          if (error.code === 1) errorMsg = 'Paws! Please allow location access in your collar settings.';
          if (error.code === 2) errorMsg = 'Your device lost the scent of the satellites.';
          if (error.code === 3) errorMsg = 'GPS Signal Timeout. Try standing in a clear field!';
          addLog(errorMsg, 'error');
        },
        options
      );
    } else {
      addLog('Your device doesn\'t support GPS. No nose found.', 'error');
    }
  };

  const handleQuickCheckIn = () => {
    if (!userLocation) {
      handleLocate();
      addLog('Locating nearest park...', 'info');
      return;
    }

    // Find nearest park
    let nearestPark: any = null;
    let minDistance = Infinity;

    parks.forEach(p => {
      const dist = Math.sqrt(Math.pow(p.location[0] - userLocation[0], 2) + Math.pow(p.location[1] - userLocation[1], 2));
      if (dist < minDistance) {
        minDistance = dist;
        nearestPark = p;
      }
    });

    if (nearestPark) {
      setSelectedPark(nearestPark);
      setMapCenter([userLocation[0], userLocation[1]]);
      setZoom(16);
      setActiveTab('map');
      addLog(`Found ${nearestPark.name} nearby!`, 'success');
    } else {
      setMapCenter([userLocation[0], userLocation[1]]);
      setZoom(16);
      addLog('No dog parks found nearby, but we found you!', 'info');
    }
  };

  const filteredParks = parks.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-emerald-50">
        <div className="text-center">
          <Dog className="w-16 h-16 text-emerald-500 animate-bounce mx-auto mb-4" />
          <p className="text-emerald-800 font-display font-bold text-xl">Loading Vienna's Parks...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-emerald-50 flex flex-col">
      {/* Content Area */}
      <div className="flex-1 relative overflow-hidden">
        <AnimatePresence mode="wait">
          {activeTab === 'map' && (
            <motion.div 
              key="map"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0"
            >
               <div className="absolute top-6 left-6 right-6 z-10 flex flex-col gap-4">
                <header className="flex justify-between items-center glass p-3 rounded-[2rem] border border-white/40 shadow-sm">
                  <div className="flex items-center gap-3 pl-2">
                    <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center shadow-lg">
                      <Dog className="w-6 h-6 text-white" />
                    </div>
                    <div className="hidden sm:block">
                      <h1 className="text-lg font-black text-emerald-900 font-display leading-tight">WIENWUFF</h1>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setShowPopular(!showPopular)}
                      className={cn(
                        "p-3 rounded-2xl shadow-lg transition-all flex flex-col items-center gap-0.5 min-w-[64px]",
                        showPopular ? "bg-emerald-800 text-white" : "bg-white/80 text-emerald-800"
                      )}
                    >
                      <TrendingUp className="w-5 h-5" />
                      <span className="text-[8px] font-black uppercase tracking-tighter">Hotspots</span>
                    </button>
                    <button 
                      onClick={() => user ? setShowProfileSetup(true) : handleLogin()}
                      className="p-3 bg-emerald-600 text-white rounded-2xl shadow-lg"
                    >
                      {user ? <Settings className="w-5 h-5" /> : <UserIcon className="w-5 h-5" />}
                    </button>
                  </div>
                </header>
                
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-600/50" />
                    <input
                      type="text"
                      placeholder="Search by park name..."
                      className="w-full pl-14 pr-6 py-4 bg-white/80 backdrop-blur-xl rounded-[2rem] shadow-xl border border-white/60 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-emerald-900"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setShowSearchSuggestions(true);
                      }}
                    />
                  </div>
                  <button onClick={() => setShowWater(!showWater)} className={cn("p-4 rounded-[2rem] shadow-xl border backdrop-blur-xl transition-all", showWater ? "bg-blue-500 text-white" : "bg-white/80 text-blue-500")}>
                    <Droplets className="w-6 h-6" />
                  </button>
                  <button onClick={handleLocate} className={cn("p-4 rounded-[2rem] shadow-xl border transition-all", isLocating ? "bg-emerald-600 text-white" : "bg-white/80 text-emerald-600")}>
                    <Locate className={cn("w-6 h-6", isLocating && "animate-pulse")} />
                  </button>
                </div>
              </div>

              <div className="absolute inset-0">
                <Map 
                  parks={filteredParks} 
                  water={water} 
                  onSelectPark={setSelectedPark} 
                  selectedParkId={selectedPark?.id} 
                  userLocation={userLocation} 
                  showWater={showWater} 
                  center={mapCenter}
                  zoom={zoom}
                />
              </div>
            </motion.div>
          )}

          {activeTab === 'community' && (
            <motion.div 
              key="community"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="absolute inset-0 bg-emerald-50 flex flex-col p-6 pt-12"
            >
              <h2 className="text-4xl font-black text-emerald-900 font-display mb-8">Community</h2>
              
              <div className="mb-8 space-y-6">
                <div>
                  <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-800/40 mb-3 ml-1 flex justify-between items-center">
                    <span>Live Pack ({onlineDogs.length})</span>
                    {onlineDogs.length > 0 && <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />}
                  </h3>
                  <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                    {onlineDogs.length === 0 ? (
                      <div className="bg-white/40 px-6 py-4 rounded-3xl border border-white/60 italic text-sm text-emerald-800/30">
                        Quiet morning... no pups checked in yet.
                      </div>
                    ) : (
                      onlineDogs.map(d => {
                        const hasUpcoming = globalSchedules.find(s => s.userId === d.userId && s.id !== d.id);
                        const friendship = friendships.find(f => f.uids.includes(d.userId) && f.status === 'accepted');
                        return (
                          <button 
                            key={d.id}
                            onClick={() => {
                              const p = parks.find(park => park.id === d.parkId);
                              if (p) setSelectedPark(p);
                              setActiveTab('map');
                            }}
                            className={cn(
                              "flex-shrink-0 bg-white p-4 rounded-3xl shadow-sm border border-emerald-100 flex items-center gap-4 hover:shadow-md transition-all active:scale-95 relative overflow-hidden",
                              d.userId === user?.uid && "ring-4 ring-emerald-500 ring-offset-2",
                              friendship && "ring-4 ring-amber-400 ring-offset-2"
                            )}
                          >
                            <div className={cn(
                              "w-12 h-12 rounded-full flex items-center justify-center text-xl shadow-inner relative",
                              d.isInsured ? "bg-amber-50 ring-2 ring-amber-400" : "bg-emerald-50 ring-2 ring-red-500",
                              friendship && "bg-amber-100 ring-amber-500"
                            )}>
                              {friendship ? '🤝' : '🐶'}
                              {hasUpcoming && (
                                <div className="absolute -top-1 -right-1 bg-amber-500 w-4 h-4 rounded-full border-2 border-white flex items-center justify-center">
                                  <Clock className="w-2 h-2 text-white" />
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="font-black text-emerald-900 text-sm whitespace-nowrap flex items-center gap-1">
                                {d.dogName}
                                {d.isInsured && <ShieldCheck className="w-3 h-3 text-amber-500" />}
                                {friendship && <Users className="w-3 h-3 text-amber-500" />}
                              </p>
                              <div className="flex flex-col">
                                <p className="text-[10px] font-black text-emerald-500 uppercase tracking-tighter">@ {d.parkName}</p>
                                {hasUpcoming && (
                                  <p className="text-[8px] font-bold text-amber-600 uppercase">Party again: {format(hasUpcoming.startTime.toDate(), 'HH:mm')}</p>
                                )}
                              </div>
                            </div>
                            {friendship && d.phoneNumber && (
                              <a 
                                href={`https://wa.me/${d.phoneNumber.replace(/\s+/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="ml-2 p-2 bg-green-500 text-white rounded-full transition-transform active:scale-90"
                              >
                                <Phone className="w-3 h-3" />
                              </a>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {globalSchedules.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                       <h3 className="text-[10px] font-black text-emerald-800/40 uppercase tracking-[0.2em]">Future Paw-ties</h3>
                       <span className="text-[8px] font-black bg-emerald-100 text-emerald-600 px-2 py-0.5 rounded-full uppercase tracking-tighter">Planned Sniffs</span>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar -mx-2 px-2">
                      {globalSchedules.map(s => (
                        <div key={s.id} className="flex-shrink-0 bg-white p-5 rounded-[2.5rem] border border-emerald-100 flex items-center gap-4 shadow-sm min-w-[200px]">
                          <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-xl shadow-inner">🦴</div>
                          <div className="min-w-0">
                            <p className="font-black text-emerald-900 text-sm whitespace-nowrap truncate">{s.dogName}</p>
                            <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter leading-none mt-1">
                              {s.startTime ? format(s.startTime.toDate(), 'HH:mm') : 'Soon'} @ {parks.find(p => p.id === s.parkId)?.name || 'Park'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-col bg-white/40 rounded-[3rem] border border-white/60 overflow-hidden shadow-sm">
                <div className="p-6 border-b border-emerald-100/30 font-black text-emerald-900 uppercase tracking-widest text-sm">Global Bark Feed</div>
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {globalMessages.map((m) => (
                    <div key={m.id} className={cn("max-w-[85%] p-4 rounded-[2rem]", m.userId === user?.uid ? "bg-emerald-600 text-white ml-auto" : "bg-white text-emerald-900 border border-emerald-50 mr-auto")}>
                      <div className="flex justify-between items-center mb-1 gap-4">
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-60">{m.dogName} @ {m.parkName}</span>
                      </div>
                      <p className="text-sm font-medium">{m.text}</p>
                    </div>
                  ))}
                </div>
                <div className="p-4 bg-white/60">
                  {!user ? (
                    <button onClick={handleLogin} className="w-full py-4 bg-emerald-100 text-emerald-600 font-black rounded-2xl">Login to Bark</button>
                  ) : !activeCheckIn ? (
                    <button onClick={() => setActiveTab('map')} className="w-full py-4 bg-emerald-50 text-emerald-400 font-black rounded-2xl border border-dashed border-emerald-200 uppercase text-[10px]">Check-in to a park first!</button>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex gap-2 overflow-x-auto no-scrollbar">
                        {[
                          `🐕 Waaau wauu is nobody here?`,
                          `🎾 ${user.dogName} wants a Playpartner!`,
                          `📞 Call the Owner Hotline!`,
                          "📢 I want to bark loud today!!",
                          "🌭 Owner has treats. Hint hint."
                        ].map(bark => (
                          <button 
                            key={bark}
                            onClick={() => {
                              setNewMessage(bark);
                              setTimeout(() => {
                                const fakeEvent = { preventDefault: () => {} } as any;
                                handleSendGlobalMessage(fakeEvent);
                              }, 100);
                            }}
                            className="px-3 py-1.5 bg-emerald-50 text-[10px] font-black text-emerald-700 rounded-xl border border-emerald-100 whitespace-nowrap active:scale-95 transition-all"
                          >
                            {bark}
                          </button>
                        ))}
                      </div>
                      <form onSubmit={handleSendGlobalMessage} className="flex gap-2">
                         <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Bark to the whole city..." className="flex-1 px-5 py-4 bg-white border-2 border-emerald-100 rounded-2xl text-sm font-bold focus:outline-none focus:border-emerald-500" />
                         <input 
                            type="file" 
                            id="global-file-upload" 
                            className="hidden" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) addLog(`Sniffing ${file.name}... global photo sharing coming soon! 🐕🌐`, 'info');
                            }}
                         />
                         <button 
                            type="button" 
                            onClick={() => document.getElementById('global-file-upload')?.click()}
                            className="p-4 bg-white border-2 border-emerald-100 text-emerald-300 rounded-2xl hover:text-emerald-500 transition-colors shadow-sm active:scale-95"
                         >
                            <Sparkles className="w-5 h-5" />
                         </button>
                         <button type="submit" disabled={!newMessage.trim()} className="p-4 bg-emerald-600 text-white rounded-2xl shadow-lg shadow-emerald-200/50"><Send className="w-5 h-5" /></button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="absolute inset-0 bg-emerald-50 p-6 pt-12 flex flex-col items-center overflow-y-auto pb-40"
            >
              <div className="w-full flex justify-between items-center mb-8 shrink-0">
                <h2 className="text-4xl font-black text-emerald-900 font-display">Dog Tag</h2>
                {user && (
                  <button onClick={() => signOut(auth)} className="p-3 bg-red-50 text-red-500 rounded-2xl hover:bg-red-500 hover:text-white transition-colors group">
                    <LogOut className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
              </div>

              {!user ? (
                <div className="w-full max-w-sm flex flex-col items-center shrink-0">
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-6 shadow-sm shrink-0"><UserIcon className="w-10 h-10 text-emerald-200" /></div>
                  <button onClick={handleLogin} className="w-full py-5 bg-emerald-600 text-white font-black rounded-[2rem] shadow-lg mb-8 active:scale-95 transition-transform shrink-0">Login with Google</button>
                  
                  <div className="w-full bg-emerald-900/5 p-6 rounded-[2.5rem] border border-emerald-900/10 mb-8 overflow-hidden">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
                        <Terminal className="w-5 h-5" />
                      </div>
                      <h4 className="font-black text-emerald-900 text-[10px] uppercase tracking-widest">Self-Hosting Guide</h4>
                    </div>
                    <div className="space-y-6">
                      <div className="flex gap-3">
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">0</div>
                        <div className="text-[10px] font-bold text-emerald-800/60 text-left leading-relaxed">
                          <span className="text-emerald-900 font-black">Create Firestore:</span>
                          <p className="mt-1">In Firebase Console, go to <b>Firestore Database</b> & click <b>Create Database</b>. Use "Start in test mode".</p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">1</div>
                        <div className="text-[10px] font-bold text-emerald-800/60 text-left leading-relaxed">
                          <span className="text-emerald-900 font-black">Authorized Domains:</span>
                          <p className="mt-1">
                            Mobile: Click ☰ → Product categories → <b>Build</b> (or All Products) → <b>Authentication</b>.
                          </p>
                          <p className="mt-1">
                            Then Settings → Authorized Domains → Add <code className="bg-white px-1 rounded">{window.location.hostname}</code>
                          </p>
                          <button 
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(window.location.hostname);
                                addLog('Domain copied! Paste this in Firebase Auth Settings.', 'success');
                              } catch (e) {
                                addLog('Copy failed.', 'error');
                              }
                            }}
                            className="mt-2 text-emerald-600 underline font-black block text-left"
                          >
                            Copy Domain ⎘
                          </button>
                          <a 
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-emerald-600 underline font-black block mt-2"
                          >
                            Open Auth Settings ↗
                          </a>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">2</div>
                        <div className="text-[10px] font-bold text-emerald-800/60 text-left leading-relaxed">
                          <span className="text-emerald-900 font-black">Firestore Rules:</span>
                          <p className="mt-1">Go to <b>Firestore Database</b> → <b>Rules</b> tab. Replace the content with the code below and click <b>Publish</b>.</p>
                          <button 
                            onClick={async () => {
                              try {
                                const rulesResponse = await fetch('/firestore.rules');
                                const rulesText = await rulesResponse.text();
                                await navigator.clipboard.writeText(rulesText);
                                addLog('Rules copied to clipboard!', 'success');
                              } catch (e) {
                                addLog('Copy failed. Open /firestore.rules file in editor.', 'error');
                              }
                            }}
                            className="mt-2 text-emerald-600 underline font-black block text-left"
                          >
                            Copy Rules to Clipboard ⎘
                          </button>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">3</div>
                        <p className="text-[10px] font-bold text-emerald-800/60 text-left leading-relaxed">
                          <span className="text-emerald-900 font-black">Enable Google:</span> In Auth → <b>Sign-in method</b>, click <b>Add new provider</b> and select <b>Google</b>.
                        </p>
                      </div>
                      <div className="flex gap-3">
                        <div className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0">4</div>
                        <div className="text-[10px] font-bold text-emerald-800/60 text-left leading-relaxed">
                          <span className="text-emerald-900 font-black">Vercel Setup:</span>
                          <p className="mt-1">1. Go to <b>Project Settings</b> → <b>Environment Variables</b>.</p>
                          <p className="mt-1">2. Add the keys below one by one.</p>
                          <p className="mt-1">3. Go to <b>Deployments</b> → Click <b>...</b> → <b>Redeploy</b>.</p>
                        </div>
                      </div>
                      <div className="mt-2 bg-black/90 p-3 rounded-xl border border-white/20 font-mono text-[8px] text-emerald-400 overflow-x-auto whitespace-pre text-left">
                        {`VITE_FIREBASE_API_KEY=${firebaseConfig.apiKey}\n`}
                        {`VITE_FIREBASE_AUTH_DOMAIN=${firebaseConfig.authDomain}\n`}
                        {`VITE_FIREBASE_PROJECT_ID=${firebaseConfig.projectId}\n`}
                        {`VITE_FIREBASE_STORAGE_BUCKET=${firebaseConfig.storageBucket}\n`}
                        {`VITE_FIREBASE_MESSAGING_SENDER_ID=${firebaseConfig.messagingSenderId}\n`}
                        {`VITE_FIREBASE_APP_ID=${firebaseConfig.appId}\n`}
                        {`VITE_FIREBASE_DATABASE_ID=${firebaseConfig.firestoreDatabaseId}`}
                      </div>
                      <button 
                        onClick={async () => {
                          addLog('Checking Firebase configuration...', 'info');
                          try {
                            const { doc, getDocFromServer } = await import('firebase/firestore');
                            const { db } = await import('./lib/firebase');
                            await getDocFromServer(doc(db, 'test', 'connection'));
                            addLog('Firebase Connection: SUCCESS!', 'success');
                          } catch (e: any) {
                            addLog(`Connection Failed: ${e.message}`, 'error');
                            if (e.message.includes('permission-denied')) {
                              addLog('Database exists but access denied. Check Firestore Rules!', 'info');
                            } else if (e.message.includes('not-found')) {
                              addLog('Database exists! Connection works.', 'success');
                            } else {
                              addLog('Ensure you clicked "Create Database" in Firebase Console.', 'info');
                            }
                          }
                        }}
                        className="w-full py-3 bg-emerald-900 text-white font-black rounded-2xl text-[10px] uppercase shadow-lg flex items-center justify-center gap-2"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Test Live Connection
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full space-y-6">
                  <div className="bg-white p-8 rounded-[3rem] shadow-xl border border-emerald-100 relative overflow-hidden">
                    {user.isInsured ? (
                      <div className="absolute top-0 right-0 bg-amber-400 text-white px-6 py-2 rounded-bl-3xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2 shadow-sm">
                        <ShieldCheck className="w-4 h-4" />
                        Insured Pack
                      </div>
                    ) : (
                      <div className="absolute top-0 right-0 bg-red-500 text-white px-6 py-2 rounded-bl-3xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2 shadow-sm">
                        <ShieldAlert className="w-4 h-4" />
                        Not Insured
                      </div>
                    )}
                    
                    <div className="flex items-center gap-6 mb-8 mt-4">
                      <div className={cn(
                        "w-24 h-24 rounded-[1.5rem] flex items-center justify-center text-5xl bg-white shadow-inner relative",
                        user.isInsured ? "ring-4 ring-amber-400" : "ring-4 ring-red-500"
                      )}>
                        🐶
                      </div>
                      <div>
                        <h3 className="text-3xl font-black text-emerald-900 leading-tight">{user.dogName}</h3>
                        <p className="text-emerald-600 font-bold uppercase text-xs tracking-wider">{user.breed || 'Wild Mixed'}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                       {user.chipNumber && (
                         <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                           <p className="text-[8px] font-black uppercase text-emerald-800/40 mb-1">Chip Number</p>
                           <p className="font-mono text-xs font-bold text-emerald-900">{user.chipNumber}</p>
                         </div>
                       )}
                       {user.vaccines && (
                         <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                           <div className="flex items-center gap-2 mb-1">
                             <Syringe className="w-3 h-3 text-emerald-600" />
                             <p className="text-[8px] font-black uppercase text-emerald-800/40">Vaccines</p>
                           </div>
                           <p className="text-xs font-bold text-emerald-900 line-clamp-1">{user.vaccines}</p>
                         </div>
                       )}
                       {user.lastVetVisit && (
                         <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                           <div className="flex items-center gap-2 mb-1">
                             <ClipboardList className="w-3 h-3 text-emerald-600" />
                             <p className="text-[8px] font-black uppercase text-emerald-800/40">Last Vet Visit</p>
                           </div>
                           <p className="text-xs font-bold text-emerald-900">{user.lastVetVisit}</p>
                         </div>
                       )}
                       {user.specialNotes && (
                         <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                           <p className="text-[8px] font-black uppercase text-emerald-800/40 mb-1">Health Notes</p>
                           <p className="text-xs font-bold text-emerald-900 line-clamp-1">{user.specialNotes}</p>
                         </div>
                       )}
                    </div>

                    <button onClick={() => setShowProfileSetup(true)} className="w-full py-4 bg-emerald-600 text-white font-black rounded-2xl shadow-lg shadow-emerald-200/50 flex items-center justify-center gap-2">
                       <Settings className="w-4 h-4" />
                       Manage Records
                    </button>
                  </div>

                  {user && (
                    <div className="space-y-4 pt-8">
                      <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black text-emerald-800/40 uppercase tracking-[0.2em]">The Pack ({friendships.filter(f => f.status === 'accepted').length})</h3>
                        <Users className="w-3 h-3 text-emerald-400" />
                      </div>
                      <div className="space-y-3">
                        {friendships.length === 0 ? (
                          <div className="bg-white/40 p-6 rounded-[2.5rem] border border-white/60 text-center">
                            <p className="text-emerald-800/40 text-[10px] font-black uppercase">No friends in the pack yet. Sniff some out at the park!</p>
                          </div>
                        ) : (
                          friendships.map(f => {
                            const isRequester = f.requesterId === user.uid;
                            const otherUid = f.uids.find((id: string) => id !== user.uid);
                            // We would ideally fetch the other user's info here.
                            // For now, we'll label them "Pack Member".
                            return (
                              <div key={f.id} className="bg-white p-5 rounded-[2.5rem] border border-emerald-100 flex items-center justify-between shadow-sm">
                                <div className="flex items-center gap-4">
                                  <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-xl">
                                    {f.status === 'accepted' ? '🐶' : '🐾'}
                                  </div>
                                  <div>
                                    <p className="font-black text-emerald-900 text-sm leading-none">
                                      {f.status === 'accepted' ? 'Pack Member' : 'Pending Paw-shake'}
                                    </p>
                                    <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter mt-1">
                                      {isRequester ? 'You sent the request' : 'Sent you a request'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  {f.status === 'pending' && !isRequester && (
                                    <button 
                                      onClick={async () => {
                                        await updateDoc(doc(db, 'friendships', f.id), { status: 'accepted', timestamp: serverTimestamp() });
                                      }}
                                      className="p-2 bg-emerald-500 text-white rounded-xl shadow-md active:scale-95 transition-all"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={async () => {
                                      await deleteDoc(doc(db, 'friendships', f.id));
                                    }}
                                    className="p-2 bg-red-50 text-red-500 rounded-xl border border-red-100 active:scale-95 transition-all"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {user && (
                    <div className="space-y-4">
                      <h3 className="text-[10px] font-black text-emerald-800/40 uppercase tracking-[0.2em] ml-1">My Future Scent Marks</h3>
                      <div className="space-y-3">
                        {globalSchedules.filter(s => s.userId === user.uid).length === 0 ? (
                          <div className="bg-white/40 p-6 rounded-[2.5rem] border border-white/60 text-center">
                            <p className="text-emerald-800/40 text-[10px] font-black uppercase">No future paws-itive plans yet.</p>
                          </div>
                        ) : (
                          globalSchedules.filter(s => s.userId === user.uid).map(s => (
                            <div key={s.id} className="bg-white p-5 rounded-[2.5rem] border border-emerald-100 flex items-center justify-between shadow-sm">
                               <div className="flex items-center gap-4">
                                  <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-xl">📅</div>
                                  <div>
                                     <p className="font-black text-emerald-900 text-sm leading-none">{format(s.startTime.toDate(), 'EEEE, HH:mm')}</p>
                                     <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter mt-1">@ {parks.find(p => p.id === s.parkId)?.name}</p>
                                  </div>
                               </div>
                               <button 
                                 onClick={async () => {
                                   try {
                                     await deleteDoc(doc(db, `parks/${s.parkId}/schedules`, s.id));
                                     addLog('Sniff cancellation confirmed. 🦴💨', 'info');
                                   } catch (e) {
                                     handleFirestoreError(e, OperationType.DELETE, `schedules/${s.id}`);
                                   }
                                 }}
                                 className="p-2 text-red-300 hover:text-red-500 transition-colors"
                               >
                                  <X className="w-4 h-4" />
                               </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {activeCheckIn && (
                    <div className="bg-emerald-600 p-6 rounded-[2.5rem] text-white shadow-xl">
                      <p className="text-[8px] font-black uppercase opacity-60 mb-2">Park Status</p>
                      <h4 className="text-xl font-black">Playing @ {activeCheckIn.parkName}</h4>
                      <button onClick={async () => { await deleteDoc(doc(db, `parks/${activeCheckIn.parkId}/checkins`, activeCheckIn.id!)); await deleteDoc(doc(db, 'activeCheckins', user.uid)); }} className="mt-4 px-4 py-2 bg-red-500/20 text-red-100 rounded-xl font-black text-[10px]">Check Out</button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Global Overlays */}
      <AnimatePresence>
        {selectedPark && (
          <ParkDetails 
            park={selectedPark} 
            onClose={() => setSelectedPark(null)} 
            onLogin={handleLogin}
            user={user} 
            activeCheckIn={activeCheckIn} 
            friendships={friendships}
            onRefreshCheckIn={() => {}} 
            addLog={addLog}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showProfileSetup && user && (
          <div className="fixed inset-0 bg-emerald-900/60 backdrop-blur-md z-[200] flex items-center justify-center p-6">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white w-full max-w-lg rounded-[3rem] p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto no-scrollbar">
              <button onClick={() => setShowProfileSetup(false)} className="absolute top-6 right-6 text-emerald-900/20 hover:text-red-500 transition-colors"><X className="w-8 h-8" /></button>
              
              <div className="mb-8">
                <h2 className="text-4xl font-black text-emerald-900 font-display">Doggy Passport</h2>
                <p className="text-emerald-800/40 font-black text-[10px] uppercase tracking-widest mt-1">Keep your records updated</p>
              </div>

              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-black uppercase tracking-widest text-emerald-600 mb-3 ml-1">Basic Info</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Dog Name</label>
                      <input type="text" value={dogNameInput} onChange={(e) => setDogNameInput(e.target.value)} placeholder="Dog's Name" className="w-full p-4 bg-emerald-50 rounded-2xl font-bold border-2 border-transparent focus:border-emerald-500 focus:outline-none transition-all" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Breed</label>
                      <input type="text" value={dogBreedInput} onChange={(e) => setDogBreedInput(e.target.value)} placeholder="Breed (e.g. Beagle)" className="w-full p-4 bg-emerald-50 rounded-2xl font-bold border-2 border-transparent focus:border-emerald-500 focus:outline-none transition-all" />
                    </div>
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between mb-3 ml-1">
                    <h3 className="text-xs font-black uppercase tracking-widest text-emerald-600">Insurance Status</h3>
                    <div className={cn("text-[8px] font-black px-2 py-1 rounded-full uppercase tracking-widest", isInsuredInput ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600")}>
                      {isInsuredInput ? "Verified" : "Action Required"}
                    </div>
                  </div>
                  <button 
                    onClick={() => setIsInsuredInput(!isInsuredInput)}
                    className={cn(
                      "w-full p-5 rounded-2xl border-2 flex items-center justify-between group transition-all",
                      isInsuredInput ? "bg-amber-50 border-amber-400" : "bg-white border-emerald-100"
                    )}
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn("p-2 rounded-xl transition-all", isInsuredInput ? "bg-amber-400 text-white" : "bg-emerald-100 text-emerald-600")}>
                        {isInsuredInput ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
                      </div>
                      <div className="text-left">
                        <p className="font-black text-emerald-900 text-sm">Dog Liability Insurance</p>
                        <p className="text-[10px] font-bold text-emerald-800/40 leading-none">Mandatory for all dogs in Vienna</p>
                      </div>
                    </div>
                    <div className={cn("w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all", isInsuredInput ? "border-amber-400 bg-amber-400 text-white" : "border-emerald-200")}>
                      {isInsuredInput && <CheckCircle2 className="w-4 h-4" />}
                    </div>
                  </button>
                </section>

                <section>
                  <h3 className="text-xs font-black uppercase tracking-widest text-emerald-600 mb-3 ml-1">Medical & Chip</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Chip Number</label>
                      <input type="text" value={chipNumberInput} onChange={(e) => setChipNumberInput(e.target.value)} placeholder="Microchip ID (e.g. 040098...)" className="w-full p-4 bg-emerald-50 rounded-2xl font-mono text-xs font-bold border-2 border-transparent focus:border-emerald-500 focus:outline-none" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Vital Vaccines</label>
                        <input type="text" value={vaccinesInput} onChange={(e) => setVaccinesInput(e.target.value)} placeholder="Rabies, DHPP, etc." className="w-full p-4 bg-emerald-50 rounded-2xl font-bold text-sm border-2 border-transparent focus:border-emerald-500 focus:outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Last Vet Visit</label>
                        <input type="text" value={lastVetVisitInput} onChange={(e) => setLastVetVisitInput(e.target.value)} placeholder="Date or Clinic" className="w-full p-4 bg-emerald-50 rounded-2xl font-bold text-sm border-2 border-transparent focus:border-emerald-500 focus:outline-none" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Special Health Notes</label>
                      <textarea value={specialNotesInput} onChange={(e) => setSpecialNotesInput(e.target.value)} placeholder="Allergies, specific needs..." className="w-full p-4 bg-emerald-50 rounded-2xl font-bold text-xs border-2 border-transparent focus:border-emerald-500 focus:outline-none h-24" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-emerald-800/40 ml-4">Phone Number (WhatsApp)</label>
                      <input type="text" value={phoneNumberInput} onChange={(e) => setPhoneNumberInput(e.target.value)} placeholder="+43 6XX XXXXXXX" className="w-full p-4 bg-emerald-50 rounded-2xl font-bold text-sm border-2 border-transparent focus:border-emerald-500 focus:outline-none" />
                      <p className="px-4 text-[8px] font-bold text-emerald-800/20 italic">Sharing your number allows your pack to bark at you on WhatsApp.</p>
                    </div>
                  </div>
                </section>

                <button onClick={handleSaveProfile} disabled={!dogNameInput.trim()} className="w-full py-6 bg-emerald-600 text-white font-black rounded-3xl shadow-xl shadow-emerald-200/50 hover:bg-emerald-700 active:scale-95 transition-all text-lg flex items-center justify-center gap-3">
                  <Dog className="w-6 h-6" />
                  Save Dog Records
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* iOS Nav Bar */}
      <nav className="bg-white/80 backdrop-blur-xl border-t border-emerald-100/30 px-6 py-4 pb-10 flex justify-between items-center z-[150] shadow-[0_-10px_25px_-5px_rgba(16,185,129,0.05)]">
        <button onClick={() => setActiveTab('map')} className={cn("flex flex-col items-center gap-1 transition-all duration-300", activeTab === 'map' ? "text-emerald-600 scale-110" : "text-emerald-900/40")}>
          <MapIcon className={cn("w-6 h-6", activeTab === 'map' ? "fill-emerald-600/10" : "")} />
          <span className="text-[10px] font-black uppercase tracking-tighter">Sniffing</span>
        </button>
        
        <button onClick={() => setActiveTab('community')} className={cn("flex flex-col items-center gap-1 transition-all duration-300", activeTab === 'community' ? "text-emerald-600 scale-110" : "text-emerald-900/40")}>
          <div className="relative">
            <MessageSquare className={cn("w-6 h-6", activeTab === 'community' ? "fill-emerald-600/10" : "")} />
            {onlineDogs.length > 0 && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />}
          </div>
          <span className="text-[10px] font-black uppercase tracking-tighter">Barking</span>
        </button>

        <button 
          onClick={handleQuickCheckIn} 
          className="flex flex-col items-center justify-center gap-1 bg-emerald-600 text-white w-14 h-14 rounded-full -mt-12 shadow-[0_10px_20px_-5px_rgba(16,185,129,0.4)] active:scale-95 transition-all border-4 border-white"
          title="Quick Paw-Checkin"
        >
          <Dog className="w-7 h-7" />
        </button>

        <button onClick={() => { setActiveTab('community'); setShowPopular(true); }} className={cn("flex flex-col items-center gap-1 transition-all duration-300", activeTab === 'popular' ? "text-emerald-600 scale-110" : "text-emerald-900/40")}>
          <div className="relative">
            <Flame className="w-6 h-6" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border-2 border-white animate-pulse" />
          </div>
          <span className="text-[10px] font-black uppercase tracking-tighter">Hotspots</span>
        </button>

        <button onClick={() => setActiveTab('profile')} className={cn("flex flex-col items-center gap-1 transition-all duration-300", activeTab === 'profile' ? "text-emerald-600 scale-110" : "text-emerald-900/40")}>
          <UserIcon className={cn("w-6 h-6", activeTab === 'profile' ? "fill-emerald-600/10" : "")} />
          <span className="text-[10px] font-black uppercase tracking-tighter">Kennel</span>
        </button>
      </nav>

      {/* Sidebar Overlay */}
      <AnimatePresence>
        {showPopular && (
          <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} className="fixed top-0 right-0 h-full w-full max-w-sm bg-white z-[180] shadow-2xl p-6 pt-24 overflow-y-auto">
            <button onClick={() => setShowPopular(false)} className="absolute top-8 right-6 text-emerald-900/20"><X className="w-8 h-8" /></button>
            <h2 className="text-3xl font-black text-emerald-900 mb-6">Hotspots</h2>
            <div className="space-y-4">
              {parks.filter(p => globalCounts[p.id] > 0).map(p => (
                <div key={p.id} onClick={() => { setSelectedPark(p); setShowPopular(false); }} className="bg-emerald-50 p-6 rounded-3xl cursor-pointer">
                  <h4 className="font-black text-lg text-emerald-900">{p.name}</h4>
                  <p className="text-emerald-600 font-bold">{globalCounts[p.id]} Dogs Playing</p>
                </div>
              ))}
              {Object.keys(globalCounts).length === 0 && <p className="text-emerald-800/40 font-black text-center py-20 uppercase tracking-widest">No active parks</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
