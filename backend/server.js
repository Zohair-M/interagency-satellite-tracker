// server.js
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(cors());

const PORT = process.env.PORT || 5000;

// Simple in-memory cache
const cache = {};
const CACHE_DURATION = 6 * 60 * 60 * 1000; // 6 hours

// High-fidelity fallback satellite list in case of network issues or CelesTrak downtime
const FALLBACK_TLES = {
  stations: `ISS (ZARYA)             
1 25544U 98067A   26211.15218593  .00008758  00000+0  16539-3 0  9990
2 25544  51.6319  87.4712 0007078 352.8836   7.2051 15.49259390578410
TIANGONG (CSS)          
1 48274U 21035A   26211.01949408  .00019887  00000+0  25599-3 0  9998
2 48274  41.4685  61.9555 0001079 294.5442  65.5284 15.585753752998`,
  weather: `NOAA 19                 
1 33591U 09005A   26211.10492837  .00000138  00000-0  10284-4 0  9994
2 33591  98.7123 234.1209 0014028 211.5649 148.4902 14.12459021839045`,
  starlink: `STARLINK-31046          
1 58123U 23150A   26211.11234902  .00009281  00000-0  18239-3 0  9992
2 58123  53.1601 102.3912 0001192 110.1293 250.0192 15.02910291209384`
};

// Classification logic mapping tracking data to space agencies (Order fixed for Galileo)
function classifyAgency(name, cospar) {
  const upperName = name.toUpperCase();
  
  if (upperName.includes('STARLINK')) return { agency: 'SpaceX', type: 'Private' };
  if (upperName.includes('ONEWEB')) return { agency: 'OneWeb', type: 'Private' };
  if (upperName.includes('FLOCK') || upperName.includes('DOVE') || upperName.includes('SUPERDOVE')) return { agency: 'Planet Labs', type: 'Private' };
  
  if (upperName.includes('RADARSAT') || upperName.includes('SCISAT') || upperName.includes('CASSIOPE')) {
    return { agency: 'CSA', type: 'State' };
  }

  // Check GALILEO namespaces FIRST to avoid name collisions with ISRO's GSAT communications array
  if (
    upperName.includes('SENTINEL') || 
    upperName.includes('GALILEO') || 
    upperName.includes('METOP') || 
    upperName.includes('ENVISAT')
  ) {
    return { agency: 'ESA', type: 'International' };
  }

  if (
    upperName.includes('CARTOSAT') || 
    upperName.includes('RESOURCESAT') || 
    upperName.includes('OCEANSAT') || 
    upperName.includes('INSAT') || 
    upperName.includes('GSAT') || 
    upperName.startsWith('EOS') || 
    upperName.includes('RISAT')
  ) {
    return { agency: 'ISRO', type: 'State' };
  }

  if (
    upperName.includes('TIANGONG') || 
    upperName.includes('BEIDOU') || 
    upperName.includes('SHENZHOU') || 
    upperName.includes('TIANZHOU') || 
    upperName.includes('FENGYUN')
  ) {
    return { agency: 'CNSA', type: 'State' };
  }

  if (
    upperName.includes('GLONASS') || 
    upperName.includes('COSMOS') || 
    upperName.includes('SOYUZ') || 
    upperName.includes('PROGRESS')
  ) {
    return { agency: 'Roscosmos', type: 'State' };
  }

  if (
    upperName.includes('NOAA') || 
    upperName.includes('GOES') || 
    upperName.includes('LANDSAT') || 
    upperName.includes('TERRA') || 
    upperName.includes('AQUA') || 
    upperName.includes('HUBBLE') || 
    upperName.includes('JWST')
  ) {
    return { agency: 'NASA', type: 'State' };
  }

  if (upperName.includes('ISS') || upperName.includes('ZARYA') || upperName.includes('KIBO')) {
    return { agency: 'Joint (NASA/Roscosmos/ESA/CSA/JAXA)', type: 'International' };
  }

  return { agency: 'Other / Multi-Agency', type: 'Unknown' };
}

// Parses standard 3-line TLE files into structured JSON array
function parseTLEText(tleText) {
  const lines = tleText.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  const satellites = [];

  for (let i = 0; i < lines.length; i += 3) {
    if (i + 2 >= lines.length) break;
    const name = lines[i];
    const tle1 = lines[i + 1];
    const tle2 = lines[i + 2];

    const cospar = tle1.substring(9, 17).trim();
    const noradId = tle1.substring(2, 7).trim();

    const classification = classifyAgency(name, cospar);

    satellites.push({
      id: noradId,
      name: name,
      cospar: cospar,
      tle1: tle1,
      tle2: tle2,
      agency: classification.agency,
      type: classification.type
    });
  }
  return satellites;
}

// Main API endpoint with fallback mechanism
app.get('/api/satellites', async (req, res) => {
  const group = req.query.group || 'stations';
  const now = Date.now();

  // Return cache if valid and contains real elements
  if (cache[group] && cache[group].data.length > 0 && (now - cache[group].timestamp < CACHE_DURATION)) {
    console.log(`[Cache Hit] Serving: ${group}`);
    return res.json(cache[group].data);
  }

  try {
    console.log(`[Cache Miss] Querying CelesTrak for group: ${group}`);
    const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=tle`;
    
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/plain, */*'
      },
      responseType: 'text',
      timeout: 6000 // 6 second request cutoff
    });

    const parsedSatellites = parseTLEText(response.data);

    if (parsedSatellites.length > 0) {
      cache[group] = {
        timestamp: now,
        data: parsedSatellites
      };
      console.log(`[Success] Processed ${parsedSatellites.length} satellites for group: ${group}`);
      return res.json(parsedSatellites);
    } else {
      throw new Error("Parsed dataset was empty");
    }
  } catch (error) {
    console.warn(`[Fallback Triggered] Failed to query CelesTrak for ${group} (${error.message}). Loading local fallback data.`);
    
    const fallbackText = FALLBACK_TLES[group] || FALLBACK_TLES['stations'];
    const fallbackData = parseTLEText(fallbackText);

    return res.json(fallbackData);
  }
});

// --- UNIFIED BUILD ENVIRONMENT MOUNTING ---

// 1. Serve static files from the compiled React frontend dist folder
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// 2. Wildcard fallback route to serve the index.html for React SPA rendering
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

app.listen(PORT, () => {
  console.log(`Satellite tracking server active on http://localhost:${PORT}`);
});