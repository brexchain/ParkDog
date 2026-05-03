import type { VercelRequest, VercelResponse } from '@vercel/node';
import axios from 'axios';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const VIENNA_DOG_PARKS_URL = 'https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:HUNDEZONEOGD&srsName=EPSG:4326&outputFormat=json';
    
    const response = await axios.get(VIENNA_DOG_PARKS_URL, {
      headers: {
        'User-Agent': 'DogParkApp/1.0'
      },
      timeout: 15000
    });
    
    const features = response.data.features || [];
    const nameCounts: Record<string, number> = {};
    
    const processedParks = features.map((feature: any) => {
      const [lng, lat] = feature.geometry.coordinates;
      const properties = feature.properties || {};
      const rawName = properties.BEZEICHNUNG || 'Dog Park';
      const address = properties.ADRESSE || '';
      
      let cleanName = rawName
        .replace(/Hundezone/gi, '')
        .replace(/Hundeauslaufplatz/gi, '')
        .replace(/\(\d+\.?\s*,?\s*.*?\)/g, '')
        .replace(/\d+\.?\s+Bezirk/gi, '')
        .trim();

      if (!cleanName) cleanName = 'Vienna Dog Park';

      return {
        id: feature.id,
        rawName,
        cleanName,
        address,
        location: [lat, lng] as [number, number]
      };
    });

    const parks = processedParks.map((p: any) => {
      nameCounts[p.cleanName] = (nameCounts[p.cleanName] || 0) + 1;
      const count = nameCounts[p.cleanName];
      const finalName = count > 1 ? `${p.cleanName} ${count}` : p.cleanName;

      let district = null;
      const nameMatch = p.rawName.match(/(\d+)\s*[\.,]/);
      if (nameMatch) {
        district = nameMatch[1];
      } else {
        const addrMatch = p.address.match(/(\d{4})/);
        if (addrMatch) {
          const zip = addrMatch[1];
          if (zip.startsWith('1')) {
            district = zip.substring(1, 3);
          }
        }
      }

      if (district && district.startsWith('0')) {
        district = district.substring(1);
      }

      return {
        id: p.id,
        name: finalName,
        description: p.address || 'Vienna Dog Park',
        location: p.location,
        district: district || 'Other'
      };
    });
    
    res.status(200).json(parks);
  } catch (error: any) {
    console.error('API error:', error?.message || error);
    const fallbackParks = [
      { id: 'fb1', name: 'Prater Dog Park (Fallback)', description: 'One of the largest dog parks in Vienna', location: [48.197, 16.402], district: '2' },
      { id: 'fb2', name: 'Stadtpark Dog Park (Fallback)', description: 'Central dog park in Stadtpark', location: [48.204, 16.380], district: '3' },
      { id: 'fb3', name: 'Augarten Dog Park (Fallback)', description: 'Beautiful historical park dog park', location: [48.225, 16.377], district: '2' },
      { id: 'fb4', name: 'Türkenschanzpark (Fallback)', description: 'Hilly and green dog park', location: [48.234, 16.333], district: '18' }
    ];
    res.status(200).json(fallbackParks);
  }
}
