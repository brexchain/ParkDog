import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DogPark, WaterFountain } from '../types';
import { Locate, Droplets } from 'lucide-react';

interface MapProps {
  parks: DogPark[];
  water?: WaterFountain[];
  onSelectPark: (park: DogPark) => void;
  selectedParkId?: string;
  userLocation?: [number, number] | null;
  showWater?: boolean;
  center?: [number, number];
  zoom?: number;
}

function ChangeView({ center, zoom = 13 }: { center: [number, number], zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

const createEmeraldIcon = () => L.divIcon({
  html: `<div style="background: white; border-radius: 12px; border: 3px solid #10b981; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);">
    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="#10b981" stroke="#10b981" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 5c.67 0 1.35.09 2 .26 1.13-2 3.05-2.76 4.83-1.87 1.78.89 2.5 3.1 1.61 4.88-.34.69-.86 1.24-1.48 1.62.66 1.55.85 3.26.54 4.95-.5 2.76-2.58 5.04-5.32 5.92-2.74.88-5.75-.14-7.44-2.52-1.69 2.38-4.7 3.4-7.44 2.52-2.74-.88-4.82-3.16-5.32-5.92-.31-1.69-.12-3.4.54-4.95-.62-.38-1.14-.93-1.48-1.62-.89-1.78-.17-3.99 1.61-4.88 1.78-.89 3.7-.13 4.83 1.87.65-.17 1.33-.26 2-.26z" opacity="0.2"/>
      <circle cx="12" cy="14" r="3.5" />
      <circle cx="8" cy="8" r="2.5" />
      <circle cx="16" cy="8" r="2.5" />
      <circle cx="5" cy="11.5" r="2" />
      <circle cx="19" cy="11.5" r="2" />
    </svg>
  </div>`,
  className: '',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

const createWaterIcon = () => L.divIcon({
  html: `<div style="background: #3b82f6; border-radius: 50%; border: 2px solid white; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; color: white;">
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z"/></svg>
  </div>`,
  className: '',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const createUserIcon = () => L.divIcon({
  html: `<div style="background: #059669; border-radius: 50%; border: 3px solid white; width: 24px; height: 24px; box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1); position: relative;"><div style="position: absolute; inset: -4px; border-radius: 50%; border: 2px solid #059669; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div></div>
  <style>
    @keyframes ping {
      75%, 100% { transform: scale(2); opacity: 0; }
    }
  </style>`,
  className: '',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

export default function Map({ 
  parks, 
  water = [], 
  onSelectPark, 
  selectedParkId, 
  userLocation,
  showWater = false,
  center,
  zoom: externalZoom
}: MapProps) {
  const viennaCenter: [number, number] = [48.2082, 16.3738];
  const selectedPark = parks.find(p => p.id === selectedParkId);

  return (
    <div className="w-full h-full relative">
      <MapContainer 
        center={center || viennaCenter} 
        zoom={externalZoom || 12} 
        className="w-full h-full z-0"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        {/* Dog Parks */}
        {parks.map((park) => (
          <Marker 
            key={park.id} 
            position={park.location}
            icon={createEmeraldIcon()}
            eventHandlers={{
              click: () => onSelectPark(park),
            }}
          >
            <Popup className="custom-popup">
              <div className="p-1">
                <div className="font-black text-emerald-900 text-sm leading-tight">{park.name}</div>
                <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mt-1">Dog Zone</div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Water Fountains */}
        {showWater && water.map((fountain) => (
          <Marker 
            key={fountain.id} 
            position={fountain.location}
            icon={createWaterIcon()}
          >
            <Popup>
              <div className="text-xs font-bold text-blue-600">Trinkbrunnen</div>
            </Popup>
          </Marker>
        ))}

        {/* User Location */}
        {userLocation && (
          <>
            <Marker position={userLocation} icon={createUserIcon()} />
            <Circle 
              center={userLocation} 
              radius={200} 
              pathOptions={{ fillColor: '#059669', fillOpacity: 0.1, color: 'transparent' }} 
            />
          </>
        )}

        {(selectedPark || center) && (
          <ChangeView center={center || selectedPark?.location || viennaCenter} zoom={externalZoom || 16} />
        )}
      </MapContainer>
    </div>
  );
}
