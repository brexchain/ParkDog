import { DogPark, WaterFountain } from '../types';

export async function fetchDogParks(): Promise<DogPark[]> {
  try {
    console.log('Fetching dog parks...');
    const response = await fetch('/api/parks');
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('Proxy responded with error:', errorData);
      throw new Error(`Failed to fetch from proxy: ${response.status}`);
    }
    const data = await response.json();
    console.log(`Fetched ${data.length} dog parks`);
    return data;
  } catch (error) {
    console.error('Detailed fetch error (Dog Parks):', error);
    // Try to detect if server is down
    fetch('/api/health').then(r => console.log('Health check result:', r.status)).catch(e => console.error('Server unreachable:', e));
    return [];
  }
}

export async function fetchWaterFountains(): Promise<WaterFountain[]> {
  try {
    const response = await fetch('/api/water');
    if (!response.ok) throw new Error(`Failed to fetch from water proxy: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error('Detailed fetch error (Water):', error);
    return [];
  }
}
