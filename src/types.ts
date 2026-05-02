export interface DogPark {
  id: string;
  name: string;
  description: string;
  location: [number, number]; // [lat, lng]
  district?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  dogName: string;
  breed?: string;
  temperament?: 'playful' | 'calm' | 'protective' | 'energetic';
  photoURL?: string;
  isInsured?: boolean;
  chipNumber?: string;
  vaccines?: string;
  lastVetVisit?: string;
  specialNotes?: string;
  phoneNumber?: string; // For WhatsApp
}

export interface Friendship {
  id: string; // sorted(uid1, uid2)
  uids: string[];
  status: 'pending' | 'accepted';
  requesterId: string;
  timestamp: any;
}

export interface WaterFountain {
  id: string;
  location: [number, number];
}

export interface CheckIn {
  id?: string;
  userId: string;
  userName: string;
  dogName: string;
  breed?: string;
  temperament?: string;
  isInsured?: boolean;
  parkId: string;
  parkName: string;
  timestamp: any; // ServerTimestamp
  phoneNumber?: string;
  duration?: number; // Estimated duration in minutes
  waves?: number;
}

export interface DogSchedule {
  id?: string;
  userId: string;
  userName: string;
  dogName: string;
  breed?: string;
  startTime: any; // Date/Timestamp
  duration: number; // Duration in minutes
  parkId: string;
}

export interface Message {
  id?: string;
  userId: string;
  userName: string;
  dogName?: string;
  text: string;
  parkId: string;
  timestamp: any; // ServerTimestamp
}
