import type { VercelRequest, VercelResponse } from '@vercel/node';
import axios from 'axios';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const VIENNA_WATER_URL = 'https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:TRINKBRUNNENOGD&srsName=EPSG:4326&outputFormat=json';
    const response = await axios.get(VIENNA_WATER_URL, {
      headers: {
        'User-Agent': 'DogParkApp/1.0'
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
    res.status(200).json(fountains);
  } catch (error) {
    console.error('Water API error:', error);
    res.status(500).json({ error: 'Failed to fetch water fountains' });
  }
}
