import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import axios from 'axios';
import cors from 'cors';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Proxy for Vienna Dog Parks
  app.get('/api/parks', async (req, res) => {
    try {
      console.log('[OGD] Fetching dog parks from Digital Wien...');
      const VIENNA_DOG_PARKS_URL = 'https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:HUNDEZONEOGD&srsName=EPSG:4326&outputFormat=json';
      
      let response;
      try {
        response = await axios.get(VIENNA_DOG_PARKS_URL, {
          headers: {
            'User-Agent': 'DogParkApp/1.0 (https://ais-dev-l2dncwzcvckssi7vow75w4-353070281273.europe-west2.run.app)'
          },
          timeout: 15000 // 15s timeout
        });
      } catch (axiosError: any) {
        console.error('[OGD] API Request failed:', axiosError.message);
        // If API fails, we could return fallback data here if we had it, 
        // but for now we'll throw to the catch block
        throw axiosError;
      }
      
      const features = response.data.features || [];
      if (features.length === 0) {
        console.warn('[OGD] API returned zero features');
      }

      const parks = features.map((feature: any) => {
        const [lng, lat] = feature.geometry.coordinates;
        const properties = feature.properties || {};
        const name = properties.BEZEICHNUNG || 'Dog Park';
        const address = properties.ADRESSE || '';
        
        // Comprehensive District Detection
        // 1. Matches "(21., ...)" or "21." or "21,"
        // 2. Matches Zip codes like 1010, 1210
        let district = null;
        
        // Try name first for "(21.," or "21." pattern
        const nameMatch = name.match(/(\d+)\s*[\.,]/);
        if (nameMatch) {
          district = nameMatch[1];
        } else {
          // Try address for zip code
          const addrMatch = address.match(/(\d{4})/);
          if (addrMatch) {
            const zip = addrMatch[1];
            if (zip.startsWith('1')) {
              district = zip.substring(1, 3);
            }
          }
        }

        // Clean up district (e.g., "01" -> "1")
        if (district && district.startsWith('0')) {
          district = district.substring(1);
        }

        return {
          id: feature.id,
          name: name,
          description: address || 'Vienna Dog Park',
          location: [lat, lng],
          district: district || 'Other'
        };
      });
      
      console.log(`[OGD] Serving ${parks.length} dog parks`);
      res.json(parks);
    } catch (error: any) {
      console.error('Proxy error:', error?.message || error);
      
      // Fallback if the API is totally down
      const fallbackParks = [
        { id: 'fb1', name: 'Prater Dog Park (Fallback)', description: 'One of the largest dog parks in Vienna', location: [48.197, 16.402], district: '2' },
        { id: 'fb2', name: 'Stadtpark Dog Park (Fallback)', description: 'Central dog park in Stadtpark', location: [48.204, 16.380], district: '3' },
        { id: 'fb3', name: 'Augarten Dog Park (Fallback)', description: 'Beautiful historical park dog park', location: [48.225, 16.377], district: '2' },
        { id: 'fb4', name: 'Türkenschanzpark (Fallback)', description: 'Hilly and green dog park', location: [48.234, 16.333], district: '18' }
      ];

      console.log(`[OGD] Serving ${fallbackParks.length} fallback dog parks`);
      res.status(200).json(fallbackParks); 
    }
  });

  // Proxy for Vienna Water Fountains
  app.get('/api/water', async (req, res) => {
    try {
      console.log('[OGD] Fetching water fountains...');
      const VIENNA_WATER_URL = 'https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:TRINKBRUNNENOGD&srsName=EPSG:4326&outputFormat=json';
      const response = await axios.get(VIENNA_WATER_URL, {
        headers: {
          'User-Agent': 'DogParkApp/1.0 (https://ais-dev-l2dncwzcvckssi7vow75w4-353070281273.europe-west2.run.app)'
        },
        timeout: 10000
      });
      const features = response.data.features || [];
      const fountains = features.map((feature: any) => {
        const [lng, lat] = feature.geometry.coordinates;
        return {
          id: feature.id,
          location: [lat, lng],
        };
      });
      res.json(fountains);
    } catch (error) {
      console.error('Water proxy error:', error);
      res.status(500).json({ error: 'Failed to fetch water fountains' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
