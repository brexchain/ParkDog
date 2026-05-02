import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  MapPin, 
  Dog, 
  Clock, 
  MessageCircle, 
  Send, 
  Sparkles,
  Waves,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  User as UserIcon,
  LogOut,
  CheckCircle2,
  Users,
  MessageSquare,
  Phone,
  UserPlus,
  UserMinus,
  Check,
} from 'lucide-react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  Timestamp, 
  where,
  serverTimestamp,
  doc,
  updateDoc,
  increment,
  deleteDoc,
  setDoc
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DogPark, Message, CheckIn, UserProfile, DogSchedule } from '../types';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}

interface ParkDetailsProps {
  park: DogPark | null;
  onClose: () => void;
  onLogin: () => void;
  user: UserProfile | null;
  activeCheckIn: CheckIn | null;
  friendships: any[];
  onRefreshCheckIn: () => void;
  addLog?: (msg: string, type: 'info' | 'error' | 'success') => void;
}

export default function ParkDetails({ 
  park, 
  onClose, 
  onLogin,
  user, 
  activeCheckIn,
  friendships,
  onRefreshCheckIn,
  addLog
}: ParkDetailsProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'chat'>('info');
  const [messages, setMessages] = useState<Message[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [schedules, setSchedules] = useState<DogSchedule[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isFullHeight, setIsFullHeight] = useState(false);
  const [parkVibe, setParkVibe] = useState<string | null>(null);
  const [isGeneratingVibe, setIsGeneratingVibe] = useState(false);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('');
  const [selectedDuration, setSelectedDuration] = useState<number>(60);
  
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!park) return;

    const chatQuery = query(
      collection(db, `parks/${park.id}/messages`),
      orderBy('timestamp', 'asc'),
      limit(50)
    );

    const checkInQuery = query(
      collection(db, `parks/${park.id}/checkins`),
      orderBy('timestamp', 'desc')
    );

    const scheduleQuery = query(
      collection(db, `parks/${park.id}/schedules`),
      where('startTime', '>=', Timestamp.now()),
      orderBy('startTime', 'asc'),
      limit(5)
    );

    const unsubscribeChat = onSnapshot(chatQuery, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Message)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `parks/${park.id}/messages`);
    });

    const unsubscribeCheckIns = onSnapshot(checkInQuery, (snapshot) => {
      setCheckIns(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CheckIn)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `parks/${park.id}/checkins`);
    });

    const unsubscribeSchedules = onSnapshot(scheduleQuery, (snapshot) => {
      setSchedules(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DogSchedule)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `parks/${park.id}/schedules`);
    });

    generateParkVibe();

    return () => {
      unsubscribeChat();
      unsubscribeCheckIns();
      unsubscribeSchedules();
    };
  }, [park]);

  const generateParkVibe = async () => {
    if (!park || isGeneratingVibe) return;
    setIsGeneratingVibe(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Write a short, funny 1-sentence "vibe check" for a dog park named ${park.name} in Vienna. Use dog puns and talk about the local Viennese dog culture. Keep it light and pup-positive!`,
      });
      
      setParkVibe(response.text?.trim() || "Ready for a paw-ty!");
    } catch (e) {
      console.error("Vibe failed", e);
      setParkVibe("Wag-tastic day at the park!");
    } finally {
      setIsGeneratingVibe(false);
    }
  };

  const handleWave = async (ci: CheckIn) => {
    if (!park || !ci.id) return;
    try {
      await updateDoc(doc(db, `parks/${park.id}/checkins`, ci.id), {
        waves: increment(1)
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `checkins/${ci.id}`);
    }
  };

  const handleFriendAction = async (otherUid: string, action: 'request' | 'accept' | 'remove') => {
    if (!user) return;
    const sortedIds = [user.uid, otherUid].sort();
    const friendshipId = sortedIds.join('_');
    const friendshipRef = doc(db, 'friendships', friendshipId);

    try {
      if (action === 'request') {
        await setDoc(friendshipRef, {
          uids: sortedIds,
          status: 'pending',
          requesterId: user.uid,
          timestamp: serverTimestamp()
        });
        addLog?.('Paw-shake request sent! 🐾', 'success');
      } else if (action === 'accept') {
        await updateDoc(friendshipRef, {
          status: 'accepted',
          timestamp: serverTimestamp()
        });
        addLog?.('New best friend in the pack! 🦴', 'success');
      } else if (action === 'remove') {
        await deleteDoc(friendshipRef);
        addLog?.('Left the pack. 💨', 'info');
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `friendships/${friendshipId}`);
    }
  };

  const getFriendship = (otherUid: string) => {
    return friendships.find(f => f.uids.includes(otherUid));
  };

  const handleScheduleVisit = async () => {
    if (!user || !park || !scheduleTime) return;
    try {
      const date = new Date(scheduleTime);
      await addDoc(collection(db, `parks/${park.id}/schedules`), {
        userId: user.uid,
        userName: user.displayName,
        dogName: user.dogName,
        breed: user.breed,
        startTime: Timestamp.fromDate(date),
        duration: 60,
        parkId: park.id
      });
      setShowScheduleForm(false);
      setScheduleTime('');
      if (addLog) addLog(`Sniffed in for later at ${format(date, 'HH:mm')}! 📅🦴`, 'success');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, `schedules`);
    }
  };

  const handleCheckIn = async () => {
    if (!user || !park) return;
    try {
      if (activeCheckIn) {
        await deleteDoc(doc(db, `parks/${activeCheckIn.parkId}/checkins`, activeCheckIn.id!));
        await deleteDoc(doc(db, 'activeCheckins', user.uid));
      }

      const checkInData: any = {
        userId: user.uid,
        userName: user.displayName || 'Human',
        dogName: user.dogName || 'Pooch',
        parkId: park.id,
        parkName: park.name,
        timestamp: serverTimestamp(),
        phoneNumber: user.phoneNumber || null,
        duration: selectedDuration,
        waves: 0,
        temperament: user.temperament || 'playful',
        isInsured: user.isInsured || false
      };

      if (user.breed) checkInData.breed = user.breed;

      const docRef = await addDoc(collection(db, `parks/${park.id}/checkins`), checkInData);
      await setDoc(doc(db, 'activeCheckins', user.uid), { ...checkInData, id: docRef.id });
      onRefreshCheckIn();
      if (addLog) addLog(`Marked territory at ${park.name}! Woof! 🐾`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `parks/${park.id}/checkins`);
    }
  };

  const handleCheckOut = async () => {
    if (!user || !activeCheckIn) return;
    try {
      await deleteDoc(doc(db, `parks/${activeCheckIn.parkId}/checkins`, activeCheckIn.id!));
      await deleteDoc(doc(db, 'activeCheckins', user.uid));
      onRefreshCheckIn();
      if (addLog) addLog('Sniff ya later, alligator! (Wait, dog?) 🐊🐕', 'info');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `activeCheckins/${user.uid}`);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !park || !newMessage.trim()) return;

    try {
      await addDoc(collection(db, `parks/${park.id}/messages`), {
        userId: user.uid,
        userName: user.displayName,
        dogName: user.dogName,
        parkId: park.id,
        text: newMessage.trim(),
        timestamp: serverTimestamp()
      });
      setNewMessage('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `parks/${park.id}/messages`);
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, activeTab]);

  if (!park) return null;

  const isCheckedInHere = activeCheckIn?.parkId === park.id;

  return (
    <motion.div 
      initial={{ y: '100%' }}
      animate={{ y: isFullHeight ? '0%' : '15%' }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 30, stiffness: 200 }}
      className="fixed bottom-0 left-0 right-0 glass rounded-t-[3rem] shadow-2xl z-[160] flex flex-col max-h-[92vh] border-t border-white/60"
      style={{ height: '85vh' }}
    >
      {/* Handle */}
      <div 
        className="w-full py-4 flex justify-center cursor-pointer active:scale-95 transition-transform"
        onClick={() => setIsFullHeight(!isFullHeight)}
      >
        <div className="w-12 h-1.5 bg-emerald-900/10 rounded-full" />
      </div>

      {/* Header */}
      <div className="px-8 pb-6 border-b border-emerald-100/30 flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-black text-emerald-900 font-display tracking-tight leading-none mb-1">{park.name}</h2>
          {!isCheckedInHere && user && (
            <button 
              onClick={handleCheckIn}
              className="mt-2 mb-2 text-[10px] font-black uppercase tracking-widest text-white bg-emerald-600 px-4 py-2 rounded-xl shadow-lg shadow-emerald-200 active:scale-95 transition-all flex items-center gap-2"
            >
              <CheckCircle2 className="w-3 h-3" />
              Quick Check-in
            </button>
          )}
          <div className="flex items-center text-[10px] font-black uppercase tracking-widest text-emerald-700 opacity-60">
            <MapPin className="w-3 h-3 mr-1" />
            {park.description}
          </div>
        </div>
        <button 
          onClick={onClose}
          className="p-3 bg-white/40 rounded-2xl text-emerald-800 hover:bg-white/80 transition-colors border border-white/60"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex px-8 border-b border-emerald-100/30 bg-white/20">
        <button
          onClick={() => setActiveTab('info')}
          className={cn(
            "flex-1 py-5 text-xs font-black uppercase tracking-widest transition-all border-b-2",
            activeTab === 'info' ? "border-emerald-600 text-emerald-600" : "border-transparent text-emerald-800/40"
          )}
        >
          <div className="flex items-center justify-center">
            <Dog className="w-4 h-4 mr-2" />
            Pack ({checkIns.length})
          </div>
        </button>
        <button
          onClick={() => setActiveTab('chat')}
          className={cn(
            "flex-1 py-5 text-sm font-black uppercase tracking-widest transition-all border-b-2 relative",
            activeTab === 'chat' ? "border-emerald-600 text-emerald-600 bg-emerald-50/50" : "border-transparent text-emerald-800/40"
          )}
        >
          <div className="flex items-center justify-center">
            <MessageCircle className="w-4 h-4 mr-2" />
            Bark Chat
            {messages.length > 0 && (
              <span className="absolute top-3 right-4 bg-red-500 text-white text-[8px] px-1.5 py-0.5 rounded-full font-black animate-bounce shadow-sm">
                {messages.length}
              </span>
            )}
          </div>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-8 py-6 no-scrollbar" ref={scrollRef}>
        {activeTab === 'info' ? (
          <div className="space-y-8 pb-24">
            
            {/* AI Park Vibe Banner */}
            {parkVibe && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-emerald-800 p-6 rounded-[2rem] border border-emerald-700 shadow-xl shadow-emerald-200/50 relative overflow-hidden group"
              >
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
                  <Sparkles className="w-12 h-12 text-white" />
                </div>
                <div className="relative z-10">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400 mb-2">AI Park Vibe</p>
                  <p className="text-white text-lg font-bold leading-snug tracking-tight italic">
                    "{parkVibe}"
                  </p>
                </div>
              </motion.div>
            )}

            {/* Check-in / Join Area */}
            <div className="bg-emerald-600/10 backdrop-blur-md p-6 rounded-[2.5rem] border border-emerald-500/20">
              {user ? (
                isCheckedInHere ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-full bg-white border-4 border-emerald-400 flex items-center justify-center text-3xl shadow-lg relative">
                        🐕
                        <div className="absolute -bottom-1 -right-1 bg-emerald-500 w-4 h-4 rounded-full border-2 border-white animate-pulse" />
                      </div>
                      <div>
                        <p className="text-emerald-900 font-black text-lg leading-tight">{user.dogName} is playing!</p>
                        <p className="text-emerald-700 text-xs font-bold opacity-70 italic">"Woof! Having so much fun!"</p>
                      </div>
                    </div>
                    <button 
                      onClick={handleCheckOut}
                      className="px-6 py-3 bg-white/80 text-red-500 text-xs font-black uppercase tracking-widest rounded-2xl border border-red-100 shadow-sm hover:border-red-500 transition-all font-display"
                    >
                      Sniff ya later!
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-emerald-900 font-black text-xl tracking-tight leading-none mb-1">Tail-wagging time?</h3>
                        <p className="text-emerald-700/60 text-xs font-bold uppercase tracking-wide">Tell the pack {user.dogName} is here!</p>
                      </div>
                      <button 
                        onClick={handleCheckIn}
                        className="px-8 py-4 bg-emerald-600 text-white font-black uppercase tracking-widest text-xs rounded-2xl shadow-xl shadow-emerald-200/50 hover:bg-emerald-700 transition-all active:scale-95"
                      >
                        Mark Territory
                      </button>
                    </div>
                    <div className="space-y-2">
                       <p className="text-[10px] font-black uppercase tracking-widest text-emerald-800/40 ml-1">Stay Duration 🦴</p>
                       <div className="flex gap-2">
                          {[30, 60, 90, 120].map(m => (
                            <button 
                              key={m} 
                              onClick={() => setSelectedDuration(m)}
                              className={cn(
                                "flex-1 py-3 rounded-xl text-[10px] font-black border transition-all",
                                selectedDuration === m ? "bg-emerald-600 text-white border-emerald-500" : "bg-white/50 text-emerald-800 border-emerald-100"
                              )}
                            >
                              {m}M
                            </button>
                          ))}
                       </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-emerald-900 font-black text-xl tracking-tight leading-none mb-1">Join the pack!</h3>
                    <button 
                      onClick={onLogin}
                      className="mt-2 px-6 py-2.5 bg-emerald-600 text-white font-black uppercase tracking-widest text-[10px] rounded-xl shadow-lg"
                    >
                      Login with Google
                    </button>
                  </div>
                  <UserIcon className="w-12 h-12 text-emerald-600/20" />
                </div>
              )}
            </div>

            {/* The Pack List */}
            <div className="space-y-4">
               <h3 className="text-[10px] font-black text-emerald-800/40 uppercase tracking-[0.2em] ml-1">Live Pack (In the wild)</h3>
               {checkIns.length === 0 ? (
                 <div className="text-center py-10 bg-white/20 rounded-[2rem] border border-white/40">
                   <Dog className="w-10 h-10 text-emerald-800/10 mx-auto mb-2" />
                   <p className="text-emerald-800/40 text-xs font-black uppercase tracking-widest">Quiet in the bushes... no pups found.</p>
                 </div>
               ) : (
                 <div className="space-y-3">
                   {checkIns.map(ci => {
                     const upcoming = schedules.find(s => s.userId === ci.userId);
                     return (
                       <div key={ci.id} className="bg-white/40 p-4 rounded-[2rem] border border-white/60 flex items-center justify-between shadow-sm hover:border-emerald-200 transition-all group">
                          <div className="flex items-center gap-4">
                             <div className={cn(
                               "w-12 h-12 rounded-full border-2 flex items-center justify-center text-xl shadow-inner relative group-hover:scale-110 transition-transform",
                               ci.isInsured ? "bg-amber-50 border-amber-400" : "bg-emerald-50 border-emerald-200"
                             )}>
                                🐶
                                {upcoming && (
                                  <div className="absolute -top-1 -right-1 bg-amber-500 w-4 h-4 rounded-full border-2 border-white flex items-center justify-center">
                                    <Clock className="w-2 h-2 text-white" />
                                  </div>
                                )}
                             </div>
                             <div>
                                <p className="font-black text-emerald-900 text-sm leading-none flex items-center gap-1">
                                  {ci.dogName}
                                  {ci.isInsured && <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />}
                                </p>
                                <div className="flex flex-col mt-0.5">
                                  <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter opacity-70">
                                     {ci.breed || 'Pup'} • {ci.temperament || 'friendly'}
                                  </p>
                                  {upcoming && (
                                    <p className="text-[8px] font-black text-amber-600 uppercase tracking-tighter mt-0.5">
                                      Next Bark: {format(upcoming.startTime.toDate(), 'HH:mm')}
                                    </p>
                                  )}
                                </div>
                             </div>
                          </div>
                          <div className="flex items-center gap-2">
                             {user && user.uid !== ci.userId && (
                               <div className="flex gap-1">
                                 {(() => {
                                   const fs = getFriendship(ci.userId);
                                   if (!fs) {
                                     return (
                                       <button 
                                         onClick={() => handleFriendAction(ci.userId, 'request')}
                                         className="p-2 bg-emerald-50 rounded-xl text-emerald-600 active:scale-95 transition-all hover:bg-emerald-600 hover:text-white border border-emerald-100"
                                         title="Send Paw-shake"
                                       >
                                         <UserPlus className="w-4 h-4" />
                                       </button>
                                     );
                                   } else if (fs.status === 'pending') {
                                     if (fs.requesterId === user.uid) {
                                       return (
                                          <div className="p-2 bg-emerald-50 rounded-xl text-emerald-300 border border-emerald-100 italic text-[8px] font-black uppercase">Pending...</div>
                                       );
                                     } else {
                                       return (
                                         <button 
                                           onClick={() => handleFriendAction(ci.userId, 'accept')}
                                           className="p-2 bg-amber-50 rounded-xl text-amber-600 active:scale-95 transition-all hover:bg-amber-500 hover:text-white border border-amber-100"
                                           title="Accept Paw-shake"
                                         >
                                           <Check className="w-4 h-4" />
                                         </button>
                                       );
                                     }
                                   } else {
                                      return (
                                        <>
                                          {ci.phoneNumber && (
                                            <a 
                                              href={`https://wa.me/${ci.phoneNumber.replace(/\s+/g, '')}`} 
                                              target="_blank" 
                                              rel="noopener noreferrer"
                                              className="p-2 bg-green-50 rounded-xl text-green-600 active:scale-95 transition-all hover:bg-green-600 hover:text-white border border-green-100"
                                              title="WhatsApp Friend"
                                            >
                                              <Phone className="w-4 h-4" />
                                            </a>
                                          )}
                                          <button 
                                            onClick={() => handleFriendAction(ci.userId, 'remove')}
                                            className="p-2 bg-red-50 rounded-xl text-red-300 active:scale-95 transition-all hover:bg-red-500 hover:text-white border border-red-100"
                                            title="Remove Friend"
                                          >
                                            <UserMinus className="w-4 h-4" />
                                          </button>
                                        </>
                                      );
                                   }
                                 })()}
                               </div>
                             )}
                             <button onClick={() => handleWave(ci)} className="p-2 bg-emerald-50 rounded-xl text-emerald-600 active:scale-95 transition-all hover:bg-emerald-600 hover:text-white shadow-sm border border-emerald-100">
                                <Sparkles className="w-4 h-4" />
                             </button>
                          </div>
                       </div>
                     );
                   })}
                 </div>
               )}
            </div>

            {/* Future Schedule List */}
            <div className="space-y-4">
               <div className="flex items-center justify-between px-2">
                 <h3 className="text-[10px] font-black text-emerald-800/40 uppercase tracking-[0.2em]">Planned Arrivals</h3>
                 <button 
                   onClick={() => setShowScheduleForm(!showScheduleForm)}
                   className="p-2 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-100"
                 >
                   <Calendar className="w-4 h-4" />
                 </button>
               </div>

               {showScheduleForm && (
                 <motion.div 
                   initial={{ opacity: 0, height: 0 }}
                   animate={{ opacity: 1, height: 'auto' }}
                   className="bg-amber-50/50 p-6 rounded-[2rem] border border-amber-200/50 space-y-4"
                 >
                    <p className="text-[10px] font-black uppercase text-amber-800/50">When are you sniffing by? 📅</p>
                    <input 
                      type="datetime-local" 
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full p-4 rounded-xl border-2 border-amber-200 focus:border-amber-500 outline-none text-sm font-bold text-amber-900"
                    />
                    <button 
                      onClick={handleScheduleVisit}
                      className="w-full py-4 bg-amber-500 text-white font-black uppercase rounded-xl shadow-lg shadow-amber-200"
                    >
                      Post to Calendar
                    </button>
                 </motion.div>
               )}

               <div className="space-y-3 pb-8">
                 {schedules.map(s => (
                   <div key={s.id} className="bg-white/20 p-4 rounded-2xl border border-white/40 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                         <Clock className="w-4 h-4 text-amber-500" />
                         <div>
                            <p className="text-xs font-black text-emerald-900 uppercase">{format(s.startTime.toDate(), 'HH:mm')} Today</p>
                            <p className="text-[9px] font-bold text-emerald-600/60 uppercase">{s.dogName} is coming!</p>
                         </div>
                      </div>
                      <span className="text-[7px] bg-amber-100 px-2 py-0.5 rounded-full font-black text-amber-600 uppercase border border-amber-200 tracking-widest">Planned</span>
                   </div>
                 ))}
               </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col pb-24">
             {messages.length === 0 ? (
               <div className="text-center py-20 flex flex-col items-center">
                 <p className="text-emerald-800/40 font-black uppercase tracking-widest text-xs">Bark something first!</p>
               </div>
             ) : (
               <div className="space-y-6">
                 {messages.map(m => (
                   <motion.div 
                     key={m.id}
                     initial={{ opacity: 0, y: 10 }}
                     animate={{ opacity: 1, y: 0 }}
                     className={cn(
                       "max-w-[85%] p-4 rounded-[2rem]",
                       m.userId === user?.uid 
                         ? "bg-emerald-600 text-white ml-auto rounded-tr-none shadow-lg shadow-emerald-200/40" 
                         : "bg-white/60 text-emerald-900 mr-auto rounded-tl-none border border-white/80"
                     )}
                   >
                     <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black uppercase tracking-widest opacity-50">{m.dogName}</span>
                        <span className="text-[8px] font-bold opacity-30">{m.timestamp ? format(m.timestamp.toDate(), 'HH:mm') : '...'}</span>
                     </div>
                     <p className="text-sm font-medium leading-relaxed">{m.text}</p>
                   </motion.div>
                 ))}
               </div>
             )}
          </div>
        )}
      </div>

      {/* Input Hub */}
      {activeTab === 'chat' && (
        <div className="p-6 pb-12 border-t border-emerald-100/30 bg-white/60 backdrop-blur-2xl">
          {user ? (
            <div className="space-y-4">
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                {[
                  `🐕 Wau wau! Who is here?`, 
                  `🎾 ${user.dogName} wants to play!`, 
                  `📢 Barking party starting soon!`, 
                  `🦴 Owner has snacks!`
                ].map(b => (
                  <button 
                    key={b}
                    onClick={() => {
                      setNewMessage(b);
                      setTimeout(() => {
                        const e = { preventDefault: () => {} } as any;
                        handleSendMessage(e);
                      }, 100);
                    }}
                    className="px-4 py-2 bg-emerald-50 text-[10px] font-black uppercase tracking-widest text-emerald-600 rounded-xl border border-emerald-100 whitespace-nowrap active:scale-95 transition-all"
                  >
                    {b}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-3 relative">
                <input 
                  type="text" 
                  value={newMessage} 
                  onChange={e => setNewMessage(e.target.value)}
                  placeholder="Bark to the pack..."
                  className="flex-1 px-8 py-5 bg-white border-2 border-emerald-100 rounded-[2.5rem] text-sm font-bold shadow-inner focus:outline-none focus:border-emerald-500 transition-all"
                />
                <input type="file" id="file-in" className="hidden" onChange={e => addLog && addLog(`Photo of ${e.target.files?.[0]?.name} sniffed! (Upload coming soon) 🐕📸`, 'info')} />
                <button type="button" onClick={() => document.getElementById('file-in')?.click()} className="p-5 bg-white border-2 border-emerald-100 text-emerald-300 rounded-[2.5rem] active:scale-95 transition-all">
                   <Sparkles className="w-6 h-6" />
                </button>
                <button type="submit" disabled={!newMessage.trim()} className="p-5 bg-emerald-600 text-white rounded-[2.5rem] shadow-xl shadow-emerald-200/50 active:scale-95 transition-all">
                   <Send className="w-6 h-6" />
                </button>
              </form>
            </div>
          ) : (
            <button onClick={onLogin} className="w-full py-4 bg-emerald-600 text-white font-black uppercase rounded-[2rem] shadow-lg">Login to Chat</button>
          )}
        </div>
      )}
    </motion.div>
  );
}
